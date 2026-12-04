import { db, and, eq, ne } from "@workspace/db";
import type { SQL } from "drizzle-orm";

interface CheckDuplicateParams {
  table: any;
  column: any;
  value: string | number | undefined;
  id?: number;
  deletedColumn?: any;
}

export async function checkDuplicate({
  table,
  column,
  value,
  id,
  deletedColumn,
}: CheckDuplicateParams): Promise<boolean> {
  // 1. Check duplicate in non-deleted records
  const conditions: SQL[] = [eq(column, value)];

  if (deletedColumn) {
    conditions.push(eq(deletedColumn, false));
  }

  if (id !== undefined) {
    conditions.push(ne(table.id, id));
  }

  const [existing] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(...conditions))
    .limit(1);

  if (existing) {
    return true;
  }

  // 2. Check whether duplicate exists in deleted records
  if (deletedColumn) {
    const deletedConditions: SQL[] = [
      eq(column, value),
      eq(deletedColumn, true),
    ];

    if (id !== undefined) {
      deletedConditions.push(ne(table.id, id));
    }

    const [deletedExisting] = await db
      .select({ id: table.id })
      .from(table)
      .where(and(...deletedConditions))
      .limit(1);
  }

  return false;
}