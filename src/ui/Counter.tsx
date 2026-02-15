type CounterProps = {
  value: number;
};

export default function Counter({ value }: CounterProps) {
  return <div className="counter">{value}</div>;
}
