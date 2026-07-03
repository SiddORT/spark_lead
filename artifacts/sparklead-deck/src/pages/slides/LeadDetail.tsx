export default function LeadDetail() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[6vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="mb-[5vh]">
        <h2 className="font-display text-[3.8vw] font-bold text-ink tracking-[-0.03em] mb-[1.5vh]">
          Lead Detail Sheet
        </h2>
        <p className="text-[1.4vw] text-sub">A 360-degree view without leaving the page.</p>
      </div>
      <div className="grid grid-cols-2 gap-[2.5vh_2vw] flex-1">
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Deal information</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Full contact, company, and deal details in one panel.
          </p>
        </div>
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Activity timeline</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Every change to the lead, recorded automatically.
          </p>
        </div>
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Notes</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Threaded conversation history with follow-up dates.
          </p>
        </div>
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Documents</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Files tagged with the pipeline stage they belong to.
          </p>
        </div>
      </div>
      <div className="flex justify-between items-end mt-[5vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">06</div>
      </div>
    </div>
  );
}
