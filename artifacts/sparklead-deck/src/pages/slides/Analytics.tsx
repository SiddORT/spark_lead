export default function Analytics() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[6vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="mb-[5vh]">
        <h2 className="font-display text-[3.8vw] font-bold text-ink tracking-[-0.03em] mb-[1.5vh]">
          Analytics
        </h2>
        <p className="text-[1.4vw] text-sub">Decisions backed by pipeline data.</p>
      </div>
      <div className="flex gap-[3vw] flex-1">
        <div className="flex-1 bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col justify-between p-[4vh_2.5vw]">
          <div className="text-[1.1vw] text-muted font-medium uppercase tracking-[0.05em]">Conversion</div>
          <div>
            <div className="font-display text-[2.4vw] font-bold text-ink leading-[1.15] mb-[1.5vh]">Rates by stage</div>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Where leads advance, and where they stall.
            </p>
          </div>
        </div>
        <div className="flex-1 bg-ink flex flex-col justify-between p-[4vh_2.5vw]">
          <div className="text-[1.1vw] text-faint font-medium uppercase tracking-[0.05em]">Trends</div>
          <div>
            <div className="font-display text-[2.4vw] font-bold text-bg leading-[1.15] mb-[1.5vh]">Win and loss over time</div>
            <p className="text-[1.2vw] leading-[1.55] text-faint">
              Momentum, visible month by month.
            </p>
          </div>
        </div>
        <div className="flex-1 bg-line flex flex-col justify-between p-[4vh_2.5vw]">
          <div className="text-[1.1vw] text-muted font-medium uppercase tracking-[0.05em]">Learning</div>
          <div>
            <div className="font-display text-[2.4vw] font-bold text-ink leading-[1.15] mb-[1.5vh]">Kill-reason breakdowns</div>
            <p className="text-[1.2vw] leading-[1.55] text-sub">
              Understand why deals were lost.
            </p>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-[5vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">11</div>
      </div>
    </div>
  );
}
