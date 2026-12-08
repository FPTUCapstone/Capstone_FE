import Link from 'next/link';

export const metadata = { title: 'Điều khoản đặt tour | TripMate' };

export default function BookingTermsPage() {
  return (
    <main lang="vi" className="mx-auto max-w-3xl px-4 py-10">
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8">
        <Link href="/tours" className="text-sm font-semibold text-[#103B39]">Xem danh sách tour</Link>
        <h1 className="text-2xl font-extrabold text-slate-900">Điều khoản đặt tour và chính sách hoàn hủy</h1>
        <section className="space-y-2">
          <h2 className="font-bold text-slate-900">Đặt tour trên TripMate</h2>
          <p>TripMate hỗ trợ đặt chỗ. Doanh nghiệp được ghi trên đơn chịu trách nhiệm tổ chức tour. Hãy kiểm tra lịch khởi hành, số khách, thông tin người đặt và chương trình tour trước khi xác nhận.</p>
        </section>
        <section className="space-y-2">
          <h2 className="font-bold text-slate-900">Thanh toán và giữ chỗ</h2>
          <p>Kiểm tra tổng tiền, khoản cần trả và hạn thanh toán trên đơn. Với đơn đặt cọc, hãy xem thêm số tiền còn lại và hạn trả số dư. Theo dõi trạng thái giao dịch trong đơn đặt tour.</p>
        </section>
        <section className="space-y-2">
          <h2 className="font-bold text-slate-900">Đổi lịch, hủy và hoàn tiền</h2>
          <p>Điều kiện áp dụng được hiển thị cho từng gói tour trước khi đặt. Mức phí hủy và số tiền được hoàn phụ thuộc vào chính sách của gói, thời điểm yêu cầu và khoản đã thanh toán. Mở đơn trong tài khoản TripMate để xem các lựa chọn hiện có và theo dõi yêu cầu.</p>
        </section>
      </div>
    </main>
  );
}
