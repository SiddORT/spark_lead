export default function Team() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body flex flex-col pt-[8vh] pb-[6vh] px-[6vw]">
      <div className="flex justify-between items-center mb-[7vh]">
        <div className="text-[1.2vw] font-semibold text-ink tracking-tight">SparkLead</div>
        <div className="w-[3vw] h-[0.4vh] bg-ink" />
      </div>
      <div className="flex flex-1 gap-[8vw]">
        <div className="flex-1">
          <h2 className="font-display text-[4.5vw] font-bold leading-[1.1] text-ink tracking-[-0.03em] mb-[4vh] [text-wrap:balance]">
            Team Management
          </h2>
          <p className="text-[1.5vw] leading-[1.6] text-sub max-w-[90%] mb-[4vh] [text-wrap:pretty]">
            Controlled onboarding, clear roles.
          </p>
          <div className="flex gap-[1vw]">
            <div className="px-[1.4vw] py-[1.2vh] bg-ink text-bg text-[1.1vw] font-mono">Admin</div>
            <div className="px-[1.4vw] py-[1.2vh] bg-card border border-line text-ink text-[1.1vw] font-mono">Manager</div>
            <div className="px-[1.4vw] py-[1.2vh] bg-card border border-line text-ink text-[1.1vw] font-mono">Member</div>
          </div>
        </div>
        <div className="flex-1 flex flex-col gap-[3.5vh] pt-[1vh]">
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Request and approve</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              New users request access; admins approve each one.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Secure onboarding</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Invited members set passwords through a one-time link.
            </p>
          </div>
          <div>
            <h3 className="text-[1.7vw] font-semibold text-ink mb-[0.8vh]">Instant revocation</h3>
            <p className="text-[1.2vw] leading-[1.55] text-muted">
              Deactivating a user ends their sessions immediately.
            </p>
          </div>
        </div>
      </div>
      <div className="flex justify-between items-end mt-auto pt-[3vh]">
        <div className="text-[0.9vw] text-faint uppercase tracking-[0.05em]">SparkLead CRM / Internal</div>
        <div className="text-[1vw] text-muted font-mono">12</div>
      </div>
    </div>
  );
}
