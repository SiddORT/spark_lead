export default function Overview() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[7vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex flex-1 gap-[8vw]">
        <div className="flex-1">
          <h2 className="font-display text-[4.5vw] font-bold leading-[1.1] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
            Product Overview
          </h2>
          <p className="text-[1.5vw] leading-[1.6] text-sub max-w-[90%] [text-wrap:pretty]">
            A full CRM for capturing, tracking, and closing leads in one place.
          </p>
        </div>
        <div className="flex-1 flex flex-col gap-[3.5vh] pt-[1vh]">
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Visual pipeline</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Drag-and-drop pipeline management across configurable stages.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Automated follow-ups</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Reminders and notifications keep every deal on schedule.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Role-based access</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Team roles governed by a live permission matrix.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Complete audit trail</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Every action recorded, system-wide.
            </p>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">02</div>
      </div>
    </div>
  );
}
