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

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E5E5',
  borderRadius: '8px',
  color: '#111111',
  fontSize: '12px',
  boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)',
};

export function ChartCard({ title, subtitle = '', children, isEmpty = false, emptyText = 'No activity in selected range.' }) {
  return (
    <div className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-card sm:p-5">
      <div className="mb-4 min-w-0">
        <h3 className="truncate font-display text-sm font-bold text-on-surface">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-secondary-text">{subtitle}</p>}
      </div>
      {isEmpty ? (
        <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-outline bg-background px-4 text-center text-xs text-secondary-text">
          {emptyText}
        </div>
      ) : (
        <div className="h-64 w-full min-w-0">{children}</div>
      )}
    </div>
  );
}

export function TimeSeriesAreaChart({ data = [], color = '#111111', name = 'Count' }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#666666' }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#666666' }} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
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
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
        <XAxis dataKey={nameKey} tick={{ fontSize: 10, fill: '#666666' }} interval="preserveStartEnd" />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#666666' }} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey={dataKey} name={name} fill={color} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StatusPieChart({ data = [] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <PieChart>
        <Pie
          data={data}
          dataKey="count"
          nameKey="key"
          cx="50%"
          cy="46%"
          innerRadius={38}
          outerRadius={72}
        >
          {data.map((entry, idx) => (
            <Cell key={entry.key || idx} fill={PALETTE[idx % PALETTE.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val, key) => [val, key]} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
