export default function FollowUp() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[7vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex flex-1 gap-[6vw]">
        <div className="flex-1">
          <h2 className="font-display text-[4.5vw] font-bold leading-[1.1] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
            Follow-Up System
          </h2>
          <p className="text-[1.5vw] leading-[1.6] text-sub max-w-[90%] mb-[4vh] [text-wrap:pretty]">
            No lead falls through the cracks.
          </p>
          <div className="flex flex-col gap-[2.2vh]">
            <p className="text-[1.25vw] leading-[1.55] text-muted">
              Dedicated Follow-Up page with quick filters.
            </p>
            <p className="text-[1.25vw] leading-[1.55] text-muted">
              Follow-up dates flow directly from notes.
            </p>
            <p className="text-[1.25vw] leading-[1.55] text-muted">
              One click from notification to the full lead.
            </p>
          </div>
        </div>
        <div className="flex-1 flex flex-col justify-center">
          <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
            <div className="px-[2vw] py-[2.4vh] border-b border-line flex items-center justify-between">
              <span className="text-[1.1vw] font-semibold text-ink uppercase tracking-[0.05em]">Follow-up bell</span>
              <span className="text-[1vw] text-faint font-mono">urgency</span>
            </div>
            <div className="px-[2vw] py-[2.6vh] border-b border-line flex items-center justify-between">
              <span className="text-[1.4vw] font-semibold text-ink">Overdue</span>
              <span className="text-[1.1vw] text-sub">needs action now</span>
            </div>
            <div className="px-[2vw] py-[2.6vh] border-b border-line flex items-center justify-between">
              <span className="text-[1.4vw] font-semibold text-ink">Today</span>
              <span className="text-[1.1vw] text-sub">due before end of day</span>
            </div>
            <div className="px-[2vw] py-[2.6vh] flex items-center justify-between">
              <span className="text-[1.4vw] font-semibold text-ink">Upcoming</span>
              <span className="text-[1.1vw] text-sub">scheduled ahead</span>
            </div>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">07</div>
      </div>
    </div>
  );
}
