export default function Timeline() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[7vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex flex-1 gap-[6vw]">
        <div className="flex-1">
          <h2 className="font-display text-[4.5vw] font-bold leading-[1.1] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
            Activity Timeline
          </h2>
          <p className="text-[1.5vw] leading-[1.6] text-sub max-w-[90%] mb-[4vh] [text-wrap:pretty]">
            An automatic story of every lead.
          </p>
          <div className="flex flex-col gap-[2.2vh]">
            <p className="text-[1.25vw] leading-[1.55] text-muted">
              Every field change recorded as it happens.
            </p>
            <p className="text-[1.25vw] leading-[1.55] text-muted">
              Notes, documents, and assignments in one feed.
            </p>
            <p className="text-[1.25vw] leading-[1.55] text-muted">
              Nothing manual — the timeline writes itself.
            </p>
          </div>
        </div>
        <div className="flex-1 flex flex-col justify-center">
          <div className="bg-ink p-[4vh_2.5vw] flex flex-col gap-[2.8vh]">
            <div className="text-[1vw] text-faint uppercase tracking-[0.05em]">Timeline feed</div>
            <p className="text-[1.25vw] leading-[1.5] text-bg font-mono">
              Status: Discovery → Proposal
            </p>
            <p className="text-[1.25vw] leading-[1.5] text-bg font-mono">
              Document uploaded: proposal_v2.pdf
            </p>
            <p className="text-[1.25vw] leading-[1.5] text-bg font-mono">
              Note added: follow up on Friday
            </p>
            <p className="text-[1.25vw] leading-[1.5] text-bg font-mono">
              Assigned to: Priya S.
            </p>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">09</div>
      </div>
    </div>
  );
}
