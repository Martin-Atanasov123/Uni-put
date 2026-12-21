// Административен CRUD сервиз. Списъците се филтрират и страницират в PostgreSQL;
// браузърът никога не изтегля цяла таблица само за да покаже една страница.
import { supabase } from "@/lib/supabase";
import { ADMIN_TABLES } from "@/components/admin/adminConfig";

const PAGE_SIZE = 10;
const EXPORT_BATCH_SIZE = 1000;
const TABLE_CONFIG = new Map(ADMIN_TABLES.map((config) => [config.table, config]));

const getConfig = (table) => {
  const config = TABLE_CONFIG.get(table);
  if (!config) throw new Error("Невалидна таблица.");
  return config;
};

const sanitizeSearch = (value) => String(value || "")
  .trim()
  .replace(/[%_\\,()'"]/g, "")
  .slice(0, 100);

// Подреждането по defaultSort (напр. university_name) не е уникално — без второ
// подреждане по първичния ключ редовете между две страници/партиди могат да се
// повторят или да изпаднат.
const applyStableOrder = (request, config) => {
  let ordered = request;
  if (config.defaultSort?.field) {
    ordered = ordered.order(config.defaultSort.field, {
      ascending: config.defaultSort.direction !== "desc",
    });
  }
  const pk = config.primaryKey || "id";
  if (pk !== config.defaultSort?.field) ordered = ordered.order(pk, { ascending: true });
  return ordered;
};

export const adminService = {
  async list(table, options = {}) {
    const config = getConfig(table);
    const page = Math.max(0, Number(options.page) || 0);
    const start = page * PAGE_SIZE;
    const queryText = sanitizeSearch(options.filters?.query);

    let request = supabase.from(table).select("*", { count: "exact" });
    if (queryText && config.searchFields?.length) {
      request = request.or(config.searchFields.map((field) => `${field}.ilike.%${queryText}%`).join(","));
    }
    request = applyStableOrder(request, config);

    const { data, error, count } = await request.range(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    const total = count || 0;
    return { page, pageSize: PAGE_SIZE, total, pages: Math.ceil(total / PAGE_SIZE), items: data || [] };
  },

  async create(table, payload) {
    getConfig(table);
    const { data, error } = await supabase.from(table).insert([payload]).select();
    if (error) throw error;
    return data?.[0] || null;
  },

  async update(table, idField, id, payload) {
    getConfig(table);
    const { data, error } = await supabase.from(table).update(payload).eq(idField, id).select();
    if (error) throw error;
    return data?.[0] || null;
  },

  async removeMany(table, idField, ids) {
    getConfig(table);
    const { error } = await supabase.from(table).delete().in(idField, ids);
    if (error) throw error;
  },

  // Обхожда таблицата на партиди от EXPORT_BATCH_SIZE реда. Извикващият
  // сериализира всяка партида веднага и я изпуска, така че като обекти в паметта
  // стои най-много една партида, а не цялата таблица.
  async *exportBatches(table) {
    const config = getConfig(table);
    for (let start = 0; ; start += EXPORT_BATCH_SIZE) {
      const request = applyStableOrder(supabase.from(table).select("*"), config);
      const { data, error } = await request.range(start, start + EXPORT_BATCH_SIZE - 1);
      if (error) throw error;
      const batch = data || [];
      if (batch.length) yield batch;
      if (batch.length < EXPORT_BATCH_SIZE) return;
    }
  },

  /** CSV като части за Blob: заглавен ред по колоните на първия запис. */
  async exportCsvParts(table) {
    const parts = [];
    let headers = null;
    for await (const batch of this.exportBatches(table)) {
      if (!headers) {
        headers = Object.keys(batch[0]);
        parts.push(headers.join(",") + "\n");
      }
      parts.push(batch.map((row) => toCsvRow(row, headers)).join("\n") + "\n");
    }
    return parts;
  },

  /** JSON бекъп на няколко таблици като части за Blob: { [id]: [редове] }. */
  async exportJsonParts(tables) {
    const parts = ["{"];
    for (const [index, { id, table }] of tables.entries()) {
      parts.push(`${index ? "," : ""}\n${JSON.stringify(id)}:[`);
      let first = true;
      for await (const batch of this.exportBatches(table)) {
        parts.push((first ? "" : ",") + batch.map((row) => JSON.stringify(row)).join(","));
        first = false;
      }
      parts.push("]");
    }
    parts.push("\n}\n");
    return parts;
  },
};

function toCsvCell(value) {
  if (value == null) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsvRow(row, headers) {
  return headers.map((h) => toCsvCell(row[h])).join(",");
}
