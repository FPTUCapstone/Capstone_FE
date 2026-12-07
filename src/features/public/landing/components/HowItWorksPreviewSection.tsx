import Link from 'next/link';
import { ROUTES } from '@/lib/routes';

const STEPS = [
  { title: 'Chọn nơi muốn ghé', description: 'Tìm địa điểm trên bản đồ và xem thông tin tham quan trước khi đưa vào kế hoạch.' },
  { title: 'Xếp lịch trong ngày', description: 'Chọn thời gian, sở thích và nhịp đi để xem thứ tự các điểm dừng được đề xuất.' },
  { title: 'Xem lại trước khi đi', description: 'Kiểm tra từng chặng trong lịch trình. Bạn có thể điều chỉnh điểm dừng cho phù hợp với cả nhóm.' },
];

export function HowItWorksPreviewSection() {
  return (
    <section aria-labelledby="planning-steps-heading" className="border-y border-border bg-white px-4 py-12 sm:px-7 sm:py-16 lg:px-9">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="planning-steps-heading" className="font-[family-name:var(--font-bricolage)] text-3xl font-extrabold tracking-tight text-text-primary sm:text-4xl">Lên lịch cho một ngày đi chơi</h2>
        <Link href={`${ROUTES.about}#planning`} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary underline decoration-primary/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
          Cách TripMate lập lịch <span aria-hidden="true">↗</span>
        </Link>
      </div>
      <ol className="mt-6 grid gap-6 sm:grid-cols-3 sm:gap-5">
        {STEPS.map((step, index) => (
          <li key={step.title} className="border-t border-border pt-4">
            <span aria-hidden="true" className="mb-3 block font-[family-name:var(--font-bricolage)] text-2xl font-bold text-accent-text">0{index + 1}</span>
            <h3 className="text-lg font-bold text-primary">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">{step.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
