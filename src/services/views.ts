import type { Section, TodoRow } from "../data/schema";
import { type TodoStatus, todoStatus } from "../domain/todo";

export interface TodoView {
  id: string;
  date: string; // the page this to-do belongs to
  section: Section;
  text: string;
  status: TodoStatus;
  position: string;
  carryCount: number;
  carriedFromId: string | null;
  movedTo: string | null; // date of the page it was moved to, when status is "moved"
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toTodoView(row: TodoRow, date: string, movedTo: string | null): TodoView {
  return {
    id: row.id,
    date,
    section: row.section,
    text: row.textMd,
    status: todoStatus(row),
    position: row.position,
    carryCount: row.carryCount,
    carriedFromId: row.carriedFromId,
    movedTo: row.movedAt ? movedTo : null,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
