import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const PALETTE = ['#000000', '#303030', '#525252', '#737373', '#969696', '#B8B8B8', '#D4D4D4'];

export function ChartCard({ title, subtitle = '', children, isEmpty = false, emptyText = 'No activity in selected range.' }) {
  return (
    <div className="rounded-xl border border-outline bg-surface p-5 shadow-card">
      <div className="mb-4">
        <h3 className="font-display text-sm font-bold text-on-surface">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-secondary-text">{subtitle}</p>}
      </div>
      {isEmpty ? (
        <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-outline bg-background text-xs text-secondary-text">
          {emptyText}
        </div>
      ) : (
        <div className="h-64 w-full">{children}</div>
      )}
    </div>
  );
}

export function TimeSeriesAreaChart({ data = [], color = '#111111', name = 'Count' }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#666666' }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#666666' }} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area
          type="monotone"
          dataKey="count"
          name={name}
          stroke={color}
          fill={color}
          fillOpacity={0.12}
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DistributionBarChart({
  data = [],
  dataKey = 'count',
  nameKey = 'key',
  color = '#181818',
  name = 'Total',
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
        <XAxis dataKey={nameKey} tick={{ fontSize: 10, fill: '#666666' }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#666666' }} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey={dataKey} name={name} fill={color} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StatusPieChart({ data = [] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="count"
          nameKey="key"
          cx="50%"
          cy="50%"
          outerRadius={76}
          label={({ key, count }) => `${key} (${count})`}
        >
          {data.map((entry, idx) => (
            <Cell key={entry.key || idx} fill={PALETTE[idx % PALETTE.length]} />
          ))}
        </Pie>
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
