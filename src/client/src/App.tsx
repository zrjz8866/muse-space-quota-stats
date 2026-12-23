import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Log = ApiResponse<typeof api, "listLogs">["logs"][number];
type Category = Log["category"];

// 示例数据：安装时先核查安装者自己的真实额度，再替换下方分类估算与真实额度数值；
// 分类占比按安装者实际工作量估算，并保留「估算 / 示例」标注直到换成其本人数据。
const CATEGORIES: Array<{
  name: Category;
  percent: number;
  calls: string;
  tokens: string;
  color: string;
}> = [
  { name: "做空间", percent: 38, calls: "约35次", tokens: "约4560万", color: "#7C5CFC" },
  { name: "主对话", percent: 32, calls: "约420次", tokens: "约3840万", color: "#2F7DE1" },
  { name: "侧边对话/发布", percent: 9, calls: "约150次", tokens: "约1080万", color: "#12B5A5" },
  { name: "浏览器任务", percent: 8, calls: "约55次", tokens: "约960万", color: "#F59E0B" },
  { name: "背景自我改进", percent: 5, calls: "约75次", tokens: "约600万", color: "#22A06B" },
  { name: "Feed与主动跟进", percent: 5, calls: "约90次", tokens: "约600万", color: "#EC6A9A" },
  { name: "其他", percent: 3, calls: "约30次", tokens: "约360万", color: "#94A3B8" },
];

function categoryColor(name: string): string {
  return CATEGORIES.find((c) => c.name === name)?.color ?? "#94A3B8";
}

function todayLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const inputClass =
  "w-full rounded-xl border border-[#D7E0EC] bg-[#F8FAFC] px-3 py-2.5 text-[15px] text-[#12263F] outline-none placeholder:text-[#9AA9BC] focus:border-[#2F7DE1] focus:bg-white";
const labelClass = "mb-1.5 block text-[13px] font-medium text-[#43566E]";

export function App() {
  const queryClient = useQueryClient();
  const logsQuery = useQuery({
    queryKey: ["quota-logs"],
    queryFn: () => api.listLogs({}),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["quota-logs"] });

  const [logDate, setLogDate] = useState(todayLocal);
  const [taskName, setTaskName] = useState("");
  const [category, setCategory] = useState<Category>("做空间");
  const [consumption, setConsumption] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const addLog = useMutation({
    mutationFn: () =>
      api.addLog({
        logDate,
        taskName: taskName.trim(),
        category,
        consumption: consumption.trim(),
        note: note.trim(),
      }),
    onSuccess: () => {
      setTaskName("");
      setConsumption("");
      setNote("");
      setFormError("");
      setNotice("已记一笔，刷新页面也不会丢。");
    },
    onError: (error) => {
      setNotice("");
      setFormError(error instanceof Error ? error.message : "保存失败，请再试一次。");
    },
    onSettled: invalidate,
  });

  const deleteLog = useMutation({
    mutationFn: (id: number) => api.deleteLog({ id }),
    onSuccess: () => setNotice("已删除这条日志。"),
    onError: (error) =>
      setFormError(error instanceof Error ? error.message : "删除失败，请再试一次。"),
    onSettled: invalidate,
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!logDate) {
      setFormError("请选择日期。");
      return;
    }
    if (!taskName.trim()) {
      setFormError("请填写任务名称。");
      return;
    }
    if (!consumption.trim()) {
      setFormError("请填写估算消耗，例如 2% 或约300万 Token。");
      return;
    }
    setFormError("");
    setNotice("");
    addLog.mutate();
  }

  const logs = logsQuery.data?.logs ?? [];

  return (
    <div className="min-h-screen bg-[#EEF2F7] font-[system-ui,'PingFang_SC','Microsoft_YaHei',sans-serif] text-[#12263F]">
      <SafeAreaTopScrim backgroundColor="#EEF2F7" />
      <main className="mx-auto w-full max-w-[920px] px-4 pt-5 pb-10 sm:px-6 sm:pt-8">
        {/* 页首 */}
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium tracking-wide text-[#6B7A8F]">额度算力统计表</p>
          <span className="shrink-0 rounded-full bg-[#DCE5F0] px-3 py-1 text-xs text-[#43566E]">
            示例数据 · 安装后替换
          </span>
        </div>

        <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">额度用在哪里</h1>
        <p className="mt-3 text-lg font-semibold text-[#1D3A5F] sm:text-xl">
          前两名（做空间＋主对话）合计 70%（示例）
        </p>
        <span className="mt-4 inline-block rounded-md bg-[#DCEBFB] px-2.5 py-1 text-xs font-medium text-[#1D5FA8]">
          分类占比为估算 · 示例数据
        </span>
        <p className="mt-4 max-w-[760px] text-sm leading-6 text-[#5B6B80]">
          逐分类调用次数和 Token 没有接口可查，下方占比、次数、Token
          都是按本周已用总量和实际工作量粗略估算、只看相对量，不是实测账单。
        </p>

        {/* 条形图 */}
        <section aria-label="分类占比条形图" className="mt-6 rounded-3xl bg-white p-5 shadow-[0_2px_16px_rgba(18,38,63,0.06)] sm:p-7">
          <ul className="space-y-5">
            {CATEGORIES.map((item) => (
              <li key={item.name}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className="text-[15px] font-medium">{item.name}</span>
                  <span className="text-sm text-[#6B7A8F] tabular-nums">
                    <strong className="mr-2 text-base font-bold text-[#12263F]">{item.percent}%</strong>
                    {item.calls} · {item.tokens}
                  </span>
                </div>
                <div
                  className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#E6ECF3]"
                  role="img"
                  aria-label={`${item.name} 占比 ${item.percent}%`}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-6 border-t border-[#E6ECF3] pt-4 text-sm text-[#6B7A8F] tabular-nums">
            合计 100% · Token 合计约 1.2 亿（示例估算）
          </p>
        </section>

        {/* 分类明细 */}
        <section aria-label="分类明细" className="mt-5 rounded-3xl bg-white p-5 shadow-[0_2px_16px_rgba(18,38,63,0.06)] sm:p-7">
          <h2 className="text-xl font-bold">分类明细</h2>
          <div className="mt-4 overflow-hidden">
            <table className="w-full border-collapse text-sm tabular-nums">
              <thead>
                <tr className="border-b border-[#E6ECF3] text-left text-[13px] text-[#6B7A8F]">
                  <th scope="col" className="py-2.5 pr-2 font-medium">分类</th>
                  <th scope="col" className="py-2.5 pr-2 font-medium">呼叫</th>
                  <th scope="col" className="py-2.5 pr-2 font-medium">占比</th>
                  <th scope="col" className="py-2.5 text-right font-medium">Token 合计</th>
                </tr>
              </thead>
              <tbody>
                {CATEGORIES.map((item) => (
                  <tr key={item.name} className="border-b border-[#EFF3F8] last:border-0">
                    <td className="py-3 pr-2 font-medium">
                      <span
                        aria-hidden="true"
                        className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </td>
                    <td className="py-3 pr-2 text-[#43566E]">{item.calls}</td>
                    <td className="py-3 pr-2 font-semibold">{item.percent}%</td>
                    <td className="py-3 text-right text-[#43566E]">{item.tokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[#8A99AD]">均为估算，不是实测账单。</p>
        </section>

        {/* 真实额度 */}
        <section aria-label="真实额度" className="mt-5 rounded-3xl bg-white p-5 shadow-[0_2px_16px_rgba(18,38,63,0.06)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">真实额度</h2>
            <span className="rounded-full bg-[#EDF1F6] px-3 py-1 text-xs text-[#6B7A8F]">
              示例数据 · 安装后核查替换
            </span>
          </div>

          <div className="mt-6">
            <p className="text-[15px] font-semibold">Muse 本周免费额度（示例）</p>
            <p className="mt-1 text-[13px] text-[#6B7A8F] tabular-nums">
              重置时间（示例）周四 20:00 · 剩余 87%
            </p>
            <p className="mt-3 text-3xl font-bold tabular-nums">
              已用 13%
            </p>
            <div
              className="mt-2.5 h-3 overflow-hidden rounded-full bg-[#E6ECF3]"
              role="img"
              aria-label="本周免费额度已用 13%，剩余 87%（示例）"
            >
              <div className="h-full rounded-full bg-[#0EA5C6]" style={{ width: "13%" }} />
            </div>
          </div>

          <div className="mt-7 border-t border-[#EFF3F8] pt-5">
            <p className="text-[15px] font-semibold">额外符元（示例）</p>
            <p className="mt-1.5 text-sm text-[#43566E] tabular-nums">已用 2% · 剩余约 50 亿个</p>
            <div
              className="mt-2.5 h-3 overflow-hidden rounded-full bg-[#E6ECF3]"
              role="img"
              aria-label="额外符元已用 2%（示例）"
            >
              <div className="h-full rounded-full bg-[#0EA5C6]" style={{ width: "2%", minWidth: 6 }} />
            </div>
          </div>

          <div className="mt-7 border-t border-[#EFF3F8] pt-5">
            <p className="text-[15px] font-semibold">云端磁盘（示例）</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">12G / 100G</p>
            <div
              className="mt-2.5 h-3 overflow-hidden rounded-full bg-[#E6ECF3]"
              role="img"
              aria-label="云端磁盘已用 12G，共 100G（示例）"
            >
              <div
                className="h-full rounded-full bg-[#0EA5C6]"
                style={{ width: `${(12 / 100) * 100}%`, minWidth: 6 }}
              />
            </div>
            <p className="mt-1.5 text-[13px] text-[#6B7A8F] tabular-nums">可用约 88G</p>
          </div>
        </section>

        {/* 任务消耗日志 */}
        <section aria-label="任务消耗日志" className="mt-5 rounded-3xl bg-white p-5 shadow-[0_2px_16px_rgba(18,38,63,0.06)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">任务消耗日志（手动记录）</h2>
            <span className="rounded-full bg-[#EDF1F6] px-3 py-1 text-xs text-[#6B7A8F]">
              无数据接口 · 自己记
            </span>
          </div>
          <p className="mt-3 text-sm leading-6 text-[#5B6B80]">
            逐任务消耗没有接口可查，手动记一笔，慢慢看出额度花在哪。
          </p>

          <form onSubmit={onSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="log-date" className={labelClass}>日期</label>
              <input
                id="log-date"
                type="date"
                className={inputClass}
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="log-category" className={labelClass}>分类</label>
              <select
                id="log-category"
                className={inputClass}
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {CATEGORIES.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="log-task" className={labelClass}>任务名称</label>
              <input
                {...FIELDS.addLog.taskName}
                id="log-task"
                className={inputClass}
                placeholder="例如：做额度统计空间"
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="log-consumption" className={labelClass}>
                估算消耗（百分比或 Token 二选一）
              </label>
              <input
                {...FIELDS.addLog.consumption}
                id="log-consumption"
                className={inputClass}
                placeholder="例如：2% 或约300万 Token"
                value={consumption}
                onChange={(e) => setConsumption(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="log-note" className={labelClass}>备注（可选）</label>
              <input
                {...FIELDS.addLog.note}
                id="log-note"
                className={inputClass}
                placeholder="例如：含两次改版"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={addLog.isPending}
                className="min-h-11 w-full rounded-xl bg-[#12263F] px-5 py-3 text-[15px] font-semibold text-white disabled:opacity-50 sm:w-auto sm:min-w-40"
              >
                {addLog.isPending ? "保存中…" : "记一笔"}
              </button>
              {formError && (
                <p role="alert" className="mt-3 text-sm text-[#C0392B]">
                  {formError}
                </p>
              )}
              {notice && !formError && (
                <p role="status" className="mt-3 text-sm text-[#1E7A4F]">
                  {notice}
                </p>
              )}
            </div>
          </form>

          <div className="mt-7 border-t border-[#EFF3F8] pt-5">
            {logsQuery.isPending ? (
              <p className="text-sm text-[#6B7A8F]">正在读取日志…</p>
            ) : logsQuery.isError ? (
              <p role="alert" className="text-sm text-[#C0392B]">
                日志读取失败，请刷新页面再试。
              </p>
            ) : logs.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F7FB] px-4 py-6 text-center text-sm text-[#6B7A8F]">
                还没有记录。做完一个任务，就在上面记一笔。
              </p>
            ) : (
              <ul className="divide-y divide-[#EFF3F8]">
                {logs.map((log) => (
                  <li key={log.id} className="flex items-start gap-3 py-3.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: categoryColor(log.category) }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium break-words">{log.taskName}</p>
                      <p className="mt-0.5 text-[13px] text-[#6B7A8F] tabular-nums">
                        {log.logDate} · {log.category} · 估算消耗 {log.consumption}
                      </p>
                      {log.note && (
                        <p className="mt-0.5 text-[13px] text-[#8A99AD] break-words">{log.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`删除日志 ${log.taskName}`}
                      disabled={deleteLog.isPending}
                      onClick={() => deleteLog.mutate(log.id)}
                      className="min-h-9 shrink-0 rounded-lg px-3 py-1.5 text-sm text-[#C0392B] hover:bg-[#FDF0EF] disabled:opacity-50"
                    >
                      删除
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <footer className="mt-7 px-1 text-xs leading-5 text-[#8A99AD]">
          分类占比为估算，真实额度为核查时点值；想更新数据对 Muse 说「更新额度统计」即可。
        </footer>
      </main>
    </div>
  );
}
