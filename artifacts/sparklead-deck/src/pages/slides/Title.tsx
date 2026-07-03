const base = import.meta.env.BASE_URL;

export default function Title() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex">
      <div className="w-[50vw] h-full pt-[8vh] pb-[8vh] px-[6vw] flex flex-col justify-between">
        <div className="flex justify-between items-center">
          <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
          <div className="text-[1vw] text-muted font-mono">2026</div>
        </div>
        <div className="flex flex-col gap-[3vh]">
          <div className="w-[3vw] h-[0.4vh] bg-accent" />
          <h1 className="font-display text-[6.5vw] font-bold leading-[1.05] text-ink tracking-[-0.04em] [text-wrap:balance]">
            SparkLead
          </h1>
          <p className="text-[1.6vw] leading-[1.5] text-sub max-w-[35vw] mt-[1vh] [text-wrap:pretty]">
            Lead Management for Modern Sales Teams
          </p>
        </div>
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">
          SparkLead — Team Access
        </div>
      </div>
      <div className="w-[50vw] h-full relative">
        <img
          src={`${base}photos/workspace.jpg`}
          crossOrigin="anonymous"
          alt="Minimal workspace"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-bg from-0% to-transparent to-10%" />
      </div>
    </div>
  );
}
