import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { OverviewTrendPoint } from '../useOverview';

export default function OverviewTrendChart({ points }: { points: OverviewTrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="#1E1F24" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: '#71717A', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#71717A', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            backgroundColor: '#212126',
            border: '1px solid #2F3037',
            borderRadius: '8px',
            fontSize: '12px',
            color: '#EDEDEF',
          }}
        />
        <Area
          type="monotone"
          dataKey="resources"
          name="Resources"
          stroke="#6C47FF"
          fill="rgba(108, 71, 255, 0.18)"
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="signups"
          name="Signups"
          stroke="#22C55E"
          fill="rgba(34, 197, 94, 0.14)"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
