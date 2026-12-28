import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { LandingVisitsPoint } from '../useOverview';

export default function LandingVisitsChart({ points }: { points: LandingVisitsPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="#1E1F24" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="day" tick={{ fill: '#71717A', fontSize: 11 }} axisLine={false} tickLine={false} />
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
          dataKey="count"
          name="Visits"
          stroke="#38BDF8"
          fill="rgba(56, 189, 248, 0.16)"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
