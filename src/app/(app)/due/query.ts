// Turns the address bar of the due list pages into a filtered list.
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { dueFilterSchema } from "@/lib/validation";
import { dueList, type DueFilter } from "@/server/due";
import { ApiError } from "@/server/errors";

export type DueSearch = {
  list?: string;
  page?: string;
  from?: string;
  to?: string;
  vaccine?: string;
  area?: string;
};

export async function loadDuePage(search: DueSearch) {
  const parsed = dueFilterSchema.safeParse(search);
  let filter: DueFilter = parsed.success ? parsed.data : {};
  let error: string | null = null;
  let data;
  try {
    data = await dueList(db, filter);
  } catch (e) {
    if (!(e instanceof ApiError) || e.code !== "BAD_RANGE") throw e;
    // Say what is wrong, and show this week instead.
    error = (await getTranslations("errors"))(e.code);
    filter = { vaccine: filter.vaccine, area: filter.area };
    data = await dueList(db, filter);
  }
  const filterQuery: Record<string, string> = Object.fromEntries(
    Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  const list: "due" | "overdue" = search.list === "due" ? "due" : "overdue";
  return { data, list, error, filterQuery };
}
