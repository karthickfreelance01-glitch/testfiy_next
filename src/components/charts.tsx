"use client";

import {
  ArcElement, BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = "Inter, system-ui, sans-serif";
ChartJS.defaults.color = "#7b869c";

export const PALETTE = {
  navy: "#1B4174",
  navyLight: "#2A5A9C",
  teal: "#E5A323",
  gold: "#f3a712",
  rose: "#e2445c",
  green: "#16a34a",
  violet: "#7c3aed",
  gray: "#c5cee0",
};
const SERIES = [PALETTE.navy, PALETTE.teal, PALETTE.gold, PALETTE.violet, PALETTE.rose, PALETTE.green, PALETTE.gray];

const grid = { color: "#eef1f6" };

export function BarChart({ labels, datasets, height = 260, horizontal, stacked, money }: { labels: string[]; datasets: { label: string; data: number[]; color?: string }[]; height?: number; horizontal?: boolean; stacked?: boolean; money?: boolean }) {
  return (
    <div style={{ height }}>
      <Bar
        data={{
          labels,
          datasets: datasets.map((d, i) => ({ label: d.label, data: d.data, backgroundColor: d.color ?? SERIES[i % SERIES.length], borderRadius: 6, maxBarThickness: 34 })),
        }}
        options={{
          indexAxis: horizontal ? "y" : "x",
          maintainAspectRatio: false,
          plugins: {
            legend: { display: datasets.length > 1, position: "bottom", labels: { boxWidth: 10, usePointStyle: true } },
            tooltip: money ? { callbacks: { label: (c) => `${c.dataset.label}: ₹${Number(c.raw).toLocaleString("en-IN")}` } } : undefined,
          },
          scales: {
            x: { stacked, grid: horizontal ? grid : { display: false } },
            y: { stacked, grid: horizontal ? { display: false } : grid, beginAtZero: true, ticks: money ? { callback: (v) => `₹${Number(v).toLocaleString("en-IN")}` } : undefined },
          },
        }}
      />
    </div>
  );
}

export function LineChart({ labels, datasets, height = 260, money }: { labels: string[]; datasets: { label: string; data: number[]; color?: string }[]; height?: number; money?: boolean }) {
  return (
    <div style={{ height }}>
      <Line
        data={{
          labels,
          datasets: datasets.map((d, i) => {
            const c = d.color ?? SERIES[i % SERIES.length];
            return { label: d.label, data: d.data, borderColor: c, backgroundColor: `${c}22`, fill: true, tension: 0.35, pointRadius: 3 };
          }),
        }}
        options={{
          maintainAspectRatio: false,
          plugins: {
            legend: { display: datasets.length > 1, position: "bottom", labels: { boxWidth: 10, usePointStyle: true } },
            tooltip: money ? { callbacks: { label: (c) => `${c.dataset.label}: ₹${Number(c.raw).toLocaleString("en-IN")}` } } : undefined,
          },
          scales: { x: { grid: { display: false } }, y: { grid, beginAtZero: true, ticks: money ? { callback: (v) => `₹${Number(v).toLocaleString("en-IN")}` } : undefined } },
        }}
      />
    </div>
  );
}

export function DoughnutChart({ labels, data, colors, height = 240, cutout = "68%" }: { labels: string[]; data: number[]; colors?: string[]; height?: number; cutout?: string }) {
  return (
    <div style={{ height }}>
      <Doughnut
        data={{ labels, datasets: [{ data, backgroundColor: colors ?? SERIES, borderWidth: 0 }] }}
        options={{ maintainAspectRatio: false, cutout, plugins: { legend: { position: "bottom", labels: { boxWidth: 10, usePointStyle: true } } } }}
      />
    </div>
  );
}

/** Percentage ring (results page). */
export function Ring({ value, max, size = 150, color = PALETTE.navy, label }: { value: number; max: number; size?: number; color?: string; label?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#edf0f6" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
      </svg>
      <div className="absolute text-center">
        <div className="font-head font-extrabold text-2xl text-ink leading-none">{value}</div>
        <div className="text-ink-3 text-xs mt-1">{label ?? `of ${max}`}</div>
      </div>
    </div>
  );
}
