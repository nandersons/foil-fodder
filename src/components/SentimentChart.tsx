"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, formatSigned } from "@/lib/format";

export function SentimentChart({
  data,
}: {
  data: { date: string; sentiment: number }[];
}) {
  if (!data.length) {
    return (
      <div className="panel flex h-64 items-center justify-center rounded-3xl text-sm text-muted">
        No videos yet. Run <code className="mx-1 text-foil">npm run ingest</code> to pull captions.
      </div>
    );
  }

  return (
    <div className="panel h-64 rounded-3xl p-4">
      <p className="mb-2 px-2 text-[11px] uppercase tracking-[0.22em] text-muted">
        Mood over time
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <defs>
            <linearGradient id="sentFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9be7dc" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#9be7dc" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tickFormatter={formatDate}
            tick={{ fill: "#9a9588", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[-1, 1]}
            tickFormatter={(value: number) => formatSigned(value)}
            tick={{ fill: "#9a9588", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={{
              background: "#12131b",
              border: "1px solid rgba(232,214,170,0.2)",
              borderRadius: 12,
            }}
            labelFormatter={(label) => formatDate(String(label))}
            formatter={(value) => [formatSigned(Number(value ?? 0)), "Sentiment"]}
          />
          <Area
            type="monotone"
            dataKey="sentiment"
            stroke="#e8d6aa"
            strokeWidth={2}
            fill="url(#sentFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
