export default function Technology() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[6vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex flex-1 gap-[6vw]">
        <div className="w-[32vw]">
          <h2 className="font-display text-[4.5vw] font-bold leading-[1.1] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
            Technology
          </h2>
          <p className="text-[1.5vw] leading-[1.6] text-sub [text-wrap:pretty]">
            A modern, typed stack from database to browser.
          </p>
        </div>
        <div className="flex-1 flex flex-col justify-center">
          <div className="flex items-baseline gap-[2vw] py-[2.4vh] border-b border-line">
            <div className="w-[9vw] text-[1vw] text-faint uppercase tracking-[0.05em]">Frontend</div>
            <div className="text-[1.4vw] font-mono text-ink">React + Vite · Tailwind CSS · TanStack Query</div>
          </div>
          <div className="flex items-baseline gap-[2vw] py-[2.4vh] border-b border-line">
            <div className="w-[9vw] text-[1vw] text-faint uppercase tracking-[0.05em]">API</div>
            <div className="text-[1.4vw] font-mono text-ink">Express · OpenAPI · Zod validation</div>
          </div>
          <div className="flex items-baseline gap-[2vw] py-[2.4vh] border-b border-line">
            <div className="w-[9vw] text-[1vw] text-faint uppercase tracking-[0.05em]">Database</div>
            <div className="text-[1.4vw] font-mono text-ink">PostgreSQL · Drizzle ORM</div>
          </div>
          <div className="flex items-baseline gap-[2vw] py-[2.4vh] border-b border-line">
            <div className="w-[9vw] text-[1vw] text-faint uppercase tracking-[0.05em]">Auth</div>
            <div className="text-[1.4vw] font-mono text-ink">JWT · 15-minute inactivity auto-logout</div>
          </div>
          <div className="flex items-baseline gap-[2vw] py-[2.4vh]">
            <div className="w-[9vw] text-[1vw] text-faint uppercase tracking-[0.05em]">Storage</div>
            <div className="text-[1.4vw] font-mono text-ink">Cloud object storage for documents</div>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">17</div>
      </div>
    </div>
  );
}
