export default function Audit() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex-1 flex flex-col justify-center max-w-[70vw]">
        <div className="w-[3vw] h-[0.4vh] bg-accent mb-[4vh]" />
        <h2 className="font-display text-[3.6vw] font-bold leading-[1.15] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
          Audit Trail: every action, permanently recorded.
        </h2>
        <p className="text-[1.6vw] leading-[1.6] text-sub max-w-[52vw] [text-wrap:pretty]">
          A system-wide immutable log captures who did what, when, and to which record — built for accountability and reviews.
        </p>
      </div>
      <div className="flex justify-between items-end">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">14</div>
      </div>
    </div>
  );
}
