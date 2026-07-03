export default function Lifecycle() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[6vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="mb-[5vh]">
        <h2 className="font-display text-[3.8vw] font-bold text-ink tracking-[-0.03em] mb-[1.5vh]">
          The Lead Lifecycle
        </h2>
        <p className="text-[1.4vw] text-sub">Capture → Qualify → Progress → Close</p>
      </div>
      <div className="flex gap-[2vw] flex-1">
        <div className="flex-1 bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_1.8vw] flex flex-col">
          <div className="text-[1vw] text-accent font-mono mb-[2vh]">01</div>
          <h3 className="font-display text-[1.8vw] font-bold text-ink mb-[1.2vh]">Capture</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            New leads enter through a rapid-creation form.
          </p>
        </div>
        <div className="flex-1 bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_1.8vw] flex flex-col">
          <div className="text-[1vw] text-accent font-mono mb-[2vh]">02</div>
          <h3 className="font-display text-[1.8vw] font-bold text-ink mb-[1.2vh]">Qualify</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Leads move through configurable pipeline stages.
          </p>
        </div>
        <div className="flex-1 bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_1.8vw] flex flex-col">
          <div className="text-[1vw] text-accent font-mono mb-[2vh]">03</div>
          <h3 className="font-display text-[1.8vw] font-bold text-ink mb-[1.2vh]">Progress</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Follow-ups keep every deal on schedule.
          </p>
        </div>
        <div className="flex-1 bg-ink p-[3vh_1.8vw] flex flex-col">
          <div className="text-[1vw] text-accent font-mono mb-[2vh]">04</div>
          <h3 className="font-display text-[1.8vw] font-bold text-bg mb-[1.2vh]">Close</h3>
          <p className="text-[1.2vw] leading-[1.55] text-faint">
            Won and lost outcomes feed analytics automatically.
          </p>
        </div>
      </div>
      <div className="flex justify-between items-end mt-[5vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">03</div>
      </div>
    </div>
  );
}
