export default function Documents() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[7vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex flex-1 gap-[8vw]">
        <div className="flex-1">
          <h2 className="font-display text-[4.5vw] font-bold leading-[1.1] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
            Documents
          </h2>
          <p className="text-[1.5vw] leading-[1.6] text-sub max-w-[90%] [text-wrap:pretty]">
            Proposals and contracts, right where the deal lives.
          </p>
        </div>
        <div className="flex-1 flex flex-col gap-[3.5vh] pt-[1vh]">
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Stage-tagged uploads</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Files carry the pipeline stage and status they belong to.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Clear file actions</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              File-type icons with view, download, and delete.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Timeline logging</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Every upload and deletion recorded on the lead timeline.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Cloud storage</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Object storage under the hood, no size anxiety.
            </p>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">08</div>
      </div>
    </div>
  );
}
