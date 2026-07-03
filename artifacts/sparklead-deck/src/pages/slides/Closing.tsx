export default function Closing() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-ink font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center">
        <div className="text-[1.2vw] font-semibold text-bg tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-accent" />
      </div>
      <div className="flex-1 flex flex-col justify-center items-center text-center">
        <h2 className="font-display text-[6vw] font-bold leading-[1.05] text-bg tracking-[-0.04em] mb-[3vh] max-w-[70vw] [text-wrap:balance]">
          One pipeline. One team. Nothing missed.
        </h2>
        <p className="text-[1.6vw] text-faint max-w-[40vw] leading-[1.5] mb-[6vh]">
          SparkLead keeps every lead moving and every teammate in sync.
        </p>
        <div className="inline-block px-[3vw] py-[2vh] bg-bg text-ink text-[1.2vw] font-mono tracking-tight">
          SparkLead — Team Access
        </div>
      </div>
      <div className="flex justify-between items-end">
        <div className="text-[0.9vw] text-muted uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">18</div>
      </div>
    </div>
  );
}
