'use client';

import Link from 'next/link';

import { PageHeader } from '@/components/layout/PageHeader';
import { adminStaffEn } from '@/features/admin/staff/resources/en';
import { StaffWorkQueue } from './StaffWorkQueue';
import { ROUTES } from '@/lib/routes';

export function StaffDashboardView() {
  const copy = adminStaffEn.staffDashboard;

  return (
    <div className="pb-16 text-[#1C2928]">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          className="mb-6"
          eyebrow={copy.eyebrow}
          title={copy.title}
          description={copy.subtitle}
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE0D4] bg-[#E8F0EA] px-2.5 py-0.5 text-xs font-bold text-[#103B39]">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                badge
              </span>
              <span>{copy.roleBadge}</span>
            </span>
          }
          actions={
            <Link
              href={ROUTES.admin.accountSecurity}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#174B4A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                lock_reset
              </span>
              <span>{copy.securityActionLabel}</span>
            </Link>
          }
        />

        <StaffWorkQueue />

        <section aria-labelledby="staff-active-modules-heading" className="mb-10">
          <div className="mb-4">
            <h2
              id="staff-active-modules-heading"
              className="text-lg font-extrabold tracking-tight text-[#1C2928] sm:text-xl"
            >
              {copy.availableSectionTitle}
            </h2>
            <p className="mt-1 text-xs text-[#5B6E69] sm:text-sm">
              {copy.availableSectionSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {copy.modules.map((module) => (
              <article
                key={module.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-5 shadow-xs transition hover:border-[#5B6E69] hover:shadow-sm"
              >
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-wider text-[#174B4A] uppercase">
                      {module.category}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#1C2928]">{module.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#5B6E69] sm:text-sm">
                    {module.description}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-[#F7F5EF]">
                  <Link
                    href={module.href}
                    className="inline-flex w-full items-center justify-between rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#103B39] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B6E69]"
                  >
                    <span>{module.actionLabel}</span>
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
