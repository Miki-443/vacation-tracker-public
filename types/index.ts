// types/index.ts
export type UUID = string;

export interface Account {
  id: UUID;
  company_id: UUID;
  email: string;
  provider: string;
  role: string;
  created_at: string;
  updated_at: string;
}

export interface Employee {
  id: UUID;
  company_id: UUID;
  name: string;
  birthday: string | null;
  first_day: string | null;
  created_at: string;
  deleted_at?: string | null;
}

export interface TagType {
  id: UUID;
  company_id: UUID;
  name: string;
  created_at: string;
}

export interface Tag {
  id: UUID;
  company_id: UUID;
  tag_type_id: UUID;
  name: string;
  color: string;
  created_at: string;
}

export interface Status {
  id: UUID;
  company_id: UUID;
  name: string;
  color: string;
  emoji?: string | null;
  created_at: string;
}

export interface DayOff {
  id: UUID;
  company_id: UUID;
  employee_id: UUID;
  date: string;
  status_id?: UUID | null;
  created_at: string;
  updated_at: string;
}
