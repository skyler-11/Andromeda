// Stand-ins for Chart.js in jsdom, which has no canvas. Use as
// `vi.mock('chart.js', () => import('@/test/chartjs.mock'))` and
// `vi.mock('react-chartjs-2', () => import('@/test/chartjs.mock'))`.
// The chart components render the type and first dataset colour so tests can see what was passed.

type StubProps = { data: { datasets: { backgroundColor?: unknown }[] } }

const element = {}

export const Chart = { register: () => undefined }
export const ArcElement = element
export const BarController = element
export const BarElement = element
export const CategoryScale = element
export const DoughnutController = element
export const Filler = element
export const Legend = element
export const LinearScale = element
export const LineController = element
export const LineElement = element
export const PointElement = element
export const Tooltip = element

function stub(kind: string) {
  return function ChartStub({ data }: StubProps) {
    return <div data-testid="chart">{`${kind} ${String(data.datasets[0]?.backgroundColor)}`}</div>
  }
}

export const Bar = stub('bar')
export const Line = stub('line')
export const Doughnut = stub('doughnut')
