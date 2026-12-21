import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { TaskPriority as PrismaTaskPriority, TaskStatus as PrismaTaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { GenerateTasksDto } from './dto/ai.dto.js';
import { TaskPriority } from '../tasks/entities/task.entity.js';

export interface GeneratedDraftTask {
  title: string;
  description: string;
  priority: TaskPriority;
}

export interface GenerateTasksResult {
  source: 'groq' | 'smart-planner';
  tasks: GeneratedDraftTask[];
}

export interface ProjectSummaryResult {
  source: 'groq' | 'smart-planner';
  healthStatus: 'on-track' | 'attention' | 'at-risk';
  summary: string;
  highlights: string[];
  recommendations: string[];
}

const VALID_PRIORITIES = new Set<string>(Object.values(TaskPriority));

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly prisma: PrismaService) {}

  private normalizePriority(raw?: string): TaskPriority {
    if (raw && VALID_PRIORITIES.has(raw)) {
      return raw as TaskPriority;
    }
    const lower = String(raw || '').toLowerCase();
    if (lower.includes('urgent') || lower.includes('kritis')) {
      return TaskPriority.URGENT;
    }
    if (lower.includes('high') || lower.includes('tinggi')) {
      return TaskPriority.HIGH;
    }
    if (lower.includes('low') || lower.includes('rendah')) {
      return TaskPriority.LOW;
    }
    return TaskPriority.MEDIUM;
  }

  private async callGroqJson<T>(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<T | null> {
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (!apiKey || apiKey === 'isi-dengan-api-key-anda') {
      return null;
    }

    try {
      const response = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
            temperature: 0.35,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(12000),
        },
      );

      if (!response.ok) {
        this.logger.warn(`Groq API responded with HTTP ${response.status}`);
        return null;
      }
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) return null;
      return JSON.parse(content) as T;
    } catch (err) {
      this.logger.warn(
        `Groq API call failed, falling back to smart-planner: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
      return null;
    }
  }

  private buildDeterministicTasks(
    projectName: string,
    goal: string,
    count: number,
  ): GeneratedDraftTask[] {
    const focus = goal.trim() || projectName.trim();
    const templates: GeneratedDraftTask[] = [
      {
        title: `Definisikan ruang lingkup & target ${focus}`,
        description: `Susun kriteria keberhasilan, daftar deliverable utama, dan batasan waktu untuk "${projectName}".`,
        priority: TaskPriority.HIGH,
      },
      {
        title: `Rancang arsitektur & alur kerja ${focus}`,
        description: `Petakan alur pengguna, struktur data, dan pembagian modul agar eksekusi tim berjalan paralel tanpa konflik.`,
        priority: TaskPriority.HIGH,
      },
      {
        title: `Implementasi fitur inti ${focus}`,
        description: `Bangun komponen dan logika utama sesuai spesifikasi dengan standar kode bersih dan validasi menyeluruh.`,
        priority: TaskPriority.URGENT,
      },
      {
        title: `Integrasi & sinkronisasi data ${projectName}`,
        description: `Hubungkan antarmuka dengan API dan database, pastikan state loading, empty, dan error tertangani rapi.`,
        priority: TaskPriority.MEDIUM,
      },
      {
        title: `Pengujian kualitas & review fungsional`,
        description: `Lakukan uji alur end-to-end, verifikasi responsivitas mobile/desktop, dan perbaiki temuan bug kritis.`,
        priority: TaskPriority.MEDIUM,
      },
      {
        title: `Persiapan rilis & dokumentasi serah terima`,
        description: `Periksa environment produksi, keamanan akses, dan dokumentasi penggunaan sebelum peluncuran.`,
        priority: TaskPriority.LOW,
      },
    ];

    return templates.slice(0, count);
  }

  async generateTasks(
    dto: GenerateTasksDto,
    userId?: string,
  ): Promise<GenerateTasksResult> {
    const count = dto.count ?? 5;
    let existingTitles: string[] = [];

    if (dto.projectId) {
      const existingTasks = await this.prisma.task.findMany({
        where: {
          projectId: dto.projectId,
          ...(userId ? { project: { ownerId: userId } } : {}),
        },
        select: { title: true },
        take: 20,
      });
      existingTitles = existingTasks.map((t) => t.title);
    }

    const groqResult = await this.callGroqJson<{
      tasks?: Array<{
        title?: string;
        description?: string;
        priority?: string;
      }>;
    }>(
      'Kamu adalah asisten manajer proyek berbahasa Indonesia yang ringkas, realistis, dan terstruktur. Selalu balas dalam JSON valid dengan struktur {"tasks":[{"title":"...","description":"...","priority":"Low|Medium|High|Urgent"}]}.',
      `Buatkan tepat ${count} draf tugas yang actionable dan tidak duplikat untuk proyek "${dto.projectName}".\nDeskripsi proyek: ${dto.projectDescription || '-'}\nTujuan spesifik: ${dto.goal || 'Menyelesaikan deliverable inti proyek tepat waktu.'}\nTugas yang sudah ada (jangan ulangi): ${existingTitles.join(', ') || 'Belum ada'}.`,
    );

    if (groqResult?.tasks && Array.isArray(groqResult.tasks) && groqResult.tasks.length > 0) {
      const normalized = groqResult.tasks
        .filter((t) => t.title && t.title.trim().length > 0)
        .slice(0, count)
        .map((t) => ({
          title: t.title!.trim(),
          description: (t.description || '').trim(),
          priority: this.normalizePriority(t.priority),
        }));

      if (normalized.length > 0) {
        return { source: 'groq', tasks: normalized };
      }
    }

    return {
      source: 'smart-planner',
      tasks: this.buildDeterministicTasks(
        dto.projectName,
        dto.goal || dto.projectDescription || '',
        count,
      ),
    };
  }

  async summarizeProject(
    projectId: string,
    userId: string,
  ): Promise<ProjectSummaryResult> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId: userId },
      include: { tasks: true },
    });
    if (!project) {
      throw new NotFoundException(
        `Project dengan ID ${projectId} tidak ditemukan.`,
      );
    }

    const total = project.tasks.length;
    const done = project.tasks.filter(
      (t) => t.status === PrismaTaskStatus.DONE,
    ).length;
    const inProgress = project.tasks.filter(
      (t) => t.status === PrismaTaskStatus.IN_PROGRESS,
    ).length;
    const review = project.tasks.filter(
      (t) => t.status === PrismaTaskStatus.REVIEW,
    ).length;
    const todo = project.tasks.filter(
      (t) => t.status === PrismaTaskStatus.TODO,
    ).length;

    const now = Date.now();
    const overdueTasks = project.tasks.filter(
      (t) =>
        t.status !== PrismaTaskStatus.DONE &&
        t.dueDate &&
        t.dueDate.getTime() < now,
    );
    const urgentOpen = project.tasks.filter(
      (t) =>
        t.status !== PrismaTaskStatus.DONE &&
        (t.priority === PrismaTaskPriority.URGENT ||
          t.priority === PrismaTaskPriority.HIGH),
    );
    const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;
    const daysToDeadline = project.deadline
      ? Math.ceil((project.deadline.getTime() - now) / 86400000)
      : null;

    const healthStatus: 'on-track' | 'attention' | 'at-risk' =
      overdueTasks.length > 0 ||
      (daysToDeadline !== null && daysToDeadline <= 3 && completionRate < 80)
        ? 'at-risk'
        : urgentOpen.length > 2 ||
            (daysToDeadline !== null && daysToDeadline <= 7 && completionRate < 60)
          ? 'attention'
          : 'on-track';

    const groqResult = await this.callGroqJson<{
      summary?: string;
      highlights?: string[];
      recommendations?: string[];
    }>(
      'Kamu adalah analis proyek berbahasa Indonesia yang lugas dan akurat. Hanya gunakan data yang diberikan. Balas dalam JSON valid: {"summary":"...","highlights":["..."],"recommendations":["..."]}.',
      `Ringkas kondisi proyek "${project.name}".\nDeskripsi: ${project.description || '-'}\nStatus: ${project.status}\nDeadline: ${project.deadline ? project.deadline.toISOString().slice(0, 10) : 'Belum ditentukan'}\nTotal tugas: ${total} (Done: ${done}, Review: ${review}, In Progress: ${inProgress}, To Do: ${todo}, Completion: ${completionRate}%)\nTugas terlambat: ${overdueTasks.map((t) => t.title).join(', ') || 'Tidak ada'}\nTugas prioritas tinggi/urgent terbuka: ${urgentOpen.map((t) => t.title).join(', ') || 'Tidak ada'}`,
    );

    if (groqResult?.summary) {
      return {
        source: 'groq',
        healthStatus,
        summary: groqResult.summary,
        highlights: Array.isArray(groqResult.highlights)
          ? groqResult.highlights.slice(0, 4)
          : [],
        recommendations: Array.isArray(groqResult.recommendations)
          ? groqResult.recommendations.slice(0, 3)
          : [],
      };
    }

    const highlights: string[] = [
      total > 0
        ? `Progres penyelesaian saat ini ${completionRate}% (${done} dari ${total} tugas selesai).`
        : 'Belum ada tugas terdaftar pada proyek ini.',
      inProgress + review > 0
        ? `${inProgress} tugas sedang dikerjakan dan ${review} tugas menunggu review.`
        : `${todo} tugas masih berada di kolom To Do.`,
    ];

    if (daysToDeadline !== null) {
      highlights.push(
        daysToDeadline < 0
          ? `Tenggat proyek telah terlewat ${Math.abs(daysToDeadline)} hari.`
          : `Sisa waktu menuju tenggat proyek: ${daysToDeadline} hari.`,
      );
    }

    const recommendations: string[] = [];
    if (total === 0) {
      recommendations.push(
        'Gunakan Generator Tugas AI untuk memecah ruang lingkup proyek menjadi langkah kerja konkret.',
      );
    }
    if (overdueTasks.length > 0) {
      recommendations.push(
        `Prioritaskan ${overdueTasks.length} tugas yang melewati tenggat: ${overdueTasks
          .slice(0, 2)
          .map((t) => `"${t.title}"`)
          .join(', ')}.`,
      );
    }
    if (review > 0) {
      recommendations.push(
        `Selesaikan peninjauan untuk ${review} tugas di kolom Review agar progres segera tercatat selesai.`,
      );
    }
    if (urgentOpen.length > 0) {
      recommendations.push(
        `Fokuskan kapasitas tim pada ${urgentOpen.length} tugas berprioritas High/Urgent terlebih dahulu.`,
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        'Ritme pengerjaan terjaga baik. Lanjutkan sinkronisasi progres berkala hingga seluruh tugas selesai.',
      );
    }

    const summary =
      total === 0
        ? `Proyek "${project.name}" siap dimulai. Tambahkan tugas pertama atau buat draf tugas otomatis agar progres dapat dipantau.`
        : `Proyek "${project.name}" berada pada tingkat penyelesaian ${completionRate}% (${done}/${total} tugas selesai) dengan status kesehatan ${
            healthStatus === 'on-track'
              ? 'terkendali'
              : healthStatus === 'attention'
                ? 'perlu perhatian'
                : 'berisiko keterlambatan'
          }.`;

    return {
      source: 'smart-planner',
      healthStatus,
      summary,
      highlights,
      recommendations,
    };
  }
}
