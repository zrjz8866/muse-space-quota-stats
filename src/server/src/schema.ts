import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const quotaLogs = sqliteTable("quota_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  logDate: text("log_date").notNull(),
  taskName: text("task_name").notNull(),
  category: text("category", {
    enum: [
      "做空间",
      "主对话",
      "侧边对话/发布",
      "浏览器任务",
      "背景自我改进",
      "Feed与主动跟进",
      "其他",
    ],
  }).notNull(),
  consumption: text("consumption").notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
