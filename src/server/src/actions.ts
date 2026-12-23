import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const categorySchema = z.enum([
  "做空间",
  "主对话",
  "侧边对话/发布",
  "浏览器任务",
  "背景自我改进",
  "Feed与主动跟进",
  "其他",
]);

const logSchema = z.object({
  id: z.number(),
  logDate: z.string(),
  taskName: z.string(),
  category: categorySchema,
  consumption: z.string(),
  note: z.string(),
  createdAt: z.string(),
});

function requireOwner(ctx: Ctx) {
  // Identified non-owners (share-link guests, collaborators) cannot write.
  // Requests with no viewer are the owner's own agent/sandbox, and the
  // platform blocks database writes for view-only guests regardless.
  if (ctx.viewer && !ctx.viewer.isOwner) {
    throw new Error("只有空间主人可以记录或删除任务消耗日志。");
  }
}

export const Actions = {
  listLogs: defineAction({
    description: "列出手动记录的任务消耗日志，按日期倒序排列。",
    request: z.object({}),
    response: z.object({ logs: z.array(logSchema) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.quotaLogs)
        .orderBy(desc(schema.quotaLogs.logDate), desc(schema.quotaLogs.id));
      return {
        logs: rows.map((row) => ({
          id: row.id,
          logDate: row.logDate,
          taskName: row.taskName,
          category: row.category,
          consumption: row.consumption,
          note: row.note,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    },
  }),

  addLog: defineAction({
    description: "新增一条手动记录的任务消耗日志并持久化保存。",
    request: z.object({
      logDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "请选择日期。"),
      taskName: z.string().trim().min(1, "请填写任务名称。").max(120, "任务名称太长了。"),
      category: categorySchema,
      consumption: z
        .string()
        .trim()
        .min(1, "请填写估算消耗，例如 2% 或约300万 Token。")
        .max(60, "估算消耗太长了。"),
      note: z.string().trim().max(300, "备注太长了。").default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.quotaLogs)
        .values({
          logDate: args.logDate,
          taskName: args.taskName,
          category: args.category,
          consumption: args.consumption,
          note: args.note,
        })
        .returning({ id: schema.quotaLogs.id });
      if (!inserted) throw new Error("保存失败，请再试一次。");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteLog: defineAction({
    description: "删除一条手动记录的任务消耗日志。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      requireOwner(ctx);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.quotaLogs).where(eq(schema.quotaLogs.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
