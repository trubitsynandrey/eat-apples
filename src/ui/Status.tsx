type StatusProps = {
  label: string;
  detail?: string;
};

export default function Status({ label, detail }: StatusProps) {
  return (
    <div>
      <div className="counter">{label}</div>
      {detail ? <div className="note">{detail}</div> : null}
    </div>
  );
}
