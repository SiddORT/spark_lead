export default function Experience() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[6vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="mb-[5vh]">
        <h2 className="font-display text-[3.8vw] font-bold text-ink tracking-[-0.03em] mb-[1.5vh]">
          Experience
        </h2>
        <p className="text-[1.4vw] text-sub">Fast, polished, everywhere.</p>
      </div>
      <div className="grid grid-cols-2 gap-[2.5vh_2vw] flex-1">
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Dark and light themes</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Full theming across every page and component.
          </p>
        </div>
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Responsive layouts</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Desktop, tablet, and mobile — tables and boards included.
          </p>
        </div>
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Consistent design language</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Modern icons and a shared component system.
          </p>
        </div>
        <div className="bg-card border border-line shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-[3vh_2vw] flex flex-col justify-center">
          <h3 className="text-[1.6vw] font-semibold text-ink mb-[1vh]">Accessible</h3>
          <p className="text-[1.2vw] leading-[1.55] text-muted">
            Keyboard navigation and screen-reader labels throughout.
          </p>
        </div>
      </div>
      <div className="flex justify-between items-end mt-[5vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">16</div>
      </div>
    </div>
  );
}
