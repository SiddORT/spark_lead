export default function Notifications() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[6vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="mb-[6vh]">
        <h2 className="font-display text-[3.8vw] font-bold text-ink tracking-[-0.03em] mb-[1.5vh]">
          Notifications
        </h2>
        <p className="text-[1.4vw] text-sub">The right people know at the right time.</p>
      </div>
      <div className="flex gap-[3vw] flex-1">
        <div className="flex-1 border-t-[0.5vh] border-ink pt-[3vh]">
          <h3 className="font-display text-[1.9vw] font-bold text-ink mb-[1.5vh]">In-app alerts</h3>
          <p className="text-[1.25vw] leading-[1.6] text-muted">
            Assignments and status changes surface instantly inside the app.
          </p>
        </div>
        <div className="flex-1 border-t-[0.5vh] border-ink pt-[3vh]">
          <h3 className="font-display text-[1.9vw] font-bold text-ink mb-[1.5vh]">Email notifications</h3>
          <p className="text-[1.25vw] leading-[1.6] text-muted">
            Key events reach the team even when they are away from the app.
          </p>
        </div>
        <div className="flex-1 border-t-[0.5vh] border-accent pt-[3vh]">
          <h3 className="font-display text-[1.9vw] font-bold text-ink mb-[1.5vh]">Header bell</h3>
          <p className="text-[1.25vw] leading-[1.6] text-muted">
            Follow-up urgency always visible from any page.
          </p>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">10</div>
      </div>
    </div>
  );
}
