// 全站唯一的重装饰：双线描边、旋转 -6°、letter-spacing .3em
export default function ArchiveStamp() {
  return (
    <span
      className="inline-block select-none border-[3px] border-double border-late px-3 py-1 text-[13px] tracking-[0.3em] text-late"
      style={{ transform: 'rotate(-6deg)' }}
      aria-label="已归档"
    >
      已归档
    </span>
  )
}
