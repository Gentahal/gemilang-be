export enum ProjectStatus {
  PLANNING = 'Planning',
  IN_PROGRESS = 'In Progress',
  ON_HOLD = 'On Hold',
  COMPLETED = 'Completed',
}

export class Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  deadline: Date | null;
  ownerId: string;
  ownerName: string;
  taskCount?: number;
  completedTaskCount?: number;
  progress?: number;
  createdAt?: Date;
  updatedAt?: Date;
}
