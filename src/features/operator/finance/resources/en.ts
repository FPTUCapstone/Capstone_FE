/**
 * Vietnamese resources for the Tour Operator Finance workspace (UC-44, UC-45, UC-46).
 * Giao diện tiếng Việt theo yêu cầu thống nhất ngôn ngữ; không viết cứng chuỗi trong component.
 */

export const financeEn = {
  nav: {
    brandTitle: 'TripMate',
    roleBadge: 'Đối tác lữ hành',
    demoBadge: 'Bản thử',
    verifiedPartner: 'Đối tác đã xác minh',
    dashboard: 'Tổng quan',
    tours: 'Gói tour',
    coupons: 'Mã ưu đãi',
    bookings: 'Đơn đặt tour',
    revenue: 'Doanh thu & phân tích',
    payouts: 'Đối soát thanh toán',
    signOut: 'Đăng xuất',
  },

  revenue: {
    formulaDecisionStatus: 'SETTLED_PAYOUT_MODEL_APPROVED_2026_11_14',
    title: 'Doanh thu & phân tích',
    subtitle:
      'Xem giá trị đặt tour, phí dự kiến, khoản đã hoàn và các khoản đã chuyển về tài khoản của bạn.',
    demoNoticeTitle: 'Đang bật chế độ tài chính thử nghiệm',
    demoNoticeDesc:
      'Số liệu bên dưới chỉ là dữ liệu mẫu để kiểm thử giao diện. Khi ra quyết định tài chính, hãy dùng báo cáo thực lấy từ sổ đối soát của hệ thống.',
    pendingNoticeTitle: 'Đang chờ kết nối máy chủ',
    refreshBtn: 'Làm mới',
    tourFiltersLoading: 'Đang tải bộ lọc tour…',
    tourFiltersError: 'Không thể tải bộ lọc tour. Vui lòng thử lại.',
    retryTourFiltersBtn: 'Tải lại bộ lọc tour',
    lastUpdatedPrefix: 'Cập nhật lúc',
    lastUpdatedNever: 'Chưa tải',

    filters: {
      title: 'Điều kiện lọc',
      startDate: 'Từ ngày',
      endDate: 'Đến ngày',
      granularity: 'Chu kỳ thống kê',
      granularityDaily: 'Theo ngày',
      granularityWeekly: 'Theo tuần',
      granularityMonthly: 'Theo tháng',
      tourPackage: 'Gói tour',
      allTours: 'Tất cả gói tour',
      applyBtn: 'Áp dụng',
      resetBtn: 'Đặt lại',
      exportBtn: 'Xuất báo cáo',
    },

    summary: {
      grossRevenue: 'Tổng giá trị đặt tour',
      grossRevenueHelp: 'Tổng giá trị đơn trước giảm giá, tính theo ngày thanh toán thành công',
      platformCommission: 'Hoa hồng nền tảng dự kiến',
      platformCommissionHelp: 'Phí nền tảng dự kiến (tỷ lệ {rate}%)',
      netAmount: 'Đã chuyển cho bạn',
      netAmountHelp: 'Các khoản đã chuyển vào tài khoản của bạn, trừ khoản bị trả về đã xác nhận',
      totalBookings: 'Tổng đơn đặt',
      totalBookingsHelp: 'Đơn có thanh toán hợp lệ trong kỳ (gồm đơn hủy có hoàn/đối soát)',
      totalParticipants: 'Tổng số khách',
      totalParticipantsHelp: 'Tổng du khách trong các đơn hợp lệ',
      refundedAmount: 'Hoàn tiền cho khách',
      refundedAmountHelp: 'Số tiền đã hoàn cho du khách trong kỳ',
    },

    settlement: {
      title: 'Chi tiết đối soát',
      subtitle: 'Số liệu tính theo ngày thanh toán thành công; khoản đã chuyển là tiền thực tế bạn đã nhận.',
      grossRevenue: 'Tổng giá trị đặt tour',
      discountsGiven: 'Giảm giá đã áp dụng',
      paymentsReceived: 'Tiền đã nhận',
      refundedAmount: 'Hoàn tiền cho khách',
      netSales: 'Doanh số thuần',
      platformCommission: 'Hoa hồng nền tảng',
      unsettledHeld: 'Đang giữ / Chưa đối soát',
      netPayout: 'Đã chuyển cho bạn',
      formulaHint: 'Chỉ tính các đợt đối soát đã hoàn tất, trừ khoản ngân hàng trả về đã được TripMate xác nhận.',
    },

    // Direct Operator Payment flow — labels override when paymentFlow = OperatorDirect.
    // Keeps the same summary card positions; only copy and help text differ.
    directFlow: {
      grossRevenueHelp: 'Tổng giá trị đặt tour thu trực tiếp qua kênh thanh toán của bạn',
      platformCommission: 'Hoa hồng phải trả TripMate',
      platformCommissionHelp: 'Hoa hồng phải trả TripMate theo bảng kê (tỷ lệ {rate}%)',
      netAmount: 'Số tiền bạn giữ lại',
      netAmountHelp: 'Giá trị đặt tour trừ hoa hồng phải trả và khoản đã hoàn',
      settlementSubtitle: 'Mô hình thanh toán trực tiếp: bạn thu tiền đặt tour; hoa hồng được tính theo bảng kê hằng tháng.',
      platformCommissionLabel: 'Hoa hồng phải trả',
      netPayoutLabel: 'Bạn giữ lại',
      formulaHint: 'Thanh toán trực tiếp: hoa hồng tính theo bảng kê hằng tháng; khoản bạn đã hoàn được trừ vào số thuần.',
    },

    chart: {
      title: 'Xu hướng doanh thu',
      subtitle: 'Doanh thu, hoàn tiền và thu nhập thuần trong kỳ đã chọn.',
      emptyChart: 'Không có dữ liệu doanh thu để vẽ biểu đồ trong kỳ này.',
      toggleTable: 'Ẩn/hiện bảng dữ liệu biểu đồ',
      periodHeader: 'Kỳ',
      grossHeader: 'Doanh thu gộp',
      refundsHeader: 'Hoàn tiền',
      netHeader: 'Đã chuyển cho bạn',
      bookingsHeader: 'Đơn đặt',
      ariaChartLabel: 'Biểu đồ xu hướng doanh thu trong kỳ đã chọn',
    },

    detailTable: {
      title: 'Chi tiết theo gói tour',
      subtitle: 'Số liệu tài chính tổng hợp theo từng gói tour.',
      colTour: 'Gói tour',
      colBookings: 'Đơn đặt',
      colParticipants: 'Số khách',
      colGross: 'Doanh thu gộp',
      colRefunded: 'Đã hoàn',
      colCommission: 'Hoa hồng',
      colNet: 'Đã chuyển cho bạn',
      empty: 'Không có gói tour nào phát sinh doanh thu theo điều kiện đã chọn.',
      showingRange: 'Hiển thị {start}–{end} trên {total} gói tour',
      pageIndicator: 'Trang {page}/{totalPages}',
      prevBtn: 'Trước',
      nextBtn: 'Sau',
    },
  },

  exportDialog: {
    title: 'Xuất báo cáo doanh thu',
    subtitle:
      'Tải báo cáo tài chính theo bộ lọc hiện tại để kế toán và đối soát.',
    closeDialogAria: 'Đóng hộp thoại',
    appliedSummaryTitle: 'Bộ lọc đang áp dụng',
    filterPeriod: 'Khoảng thời gian',
    filterGranularity: 'Chu kỳ',
    filterTour: 'Phạm vi tour',
    allToursLabel: 'Tất cả gói tour',
    formatLabel: 'Định dạng tệp xuất',
    formatXlsxOnly: 'Bảng tính Excel (.xlsx)',
    demoNotSupportedNotice:
      'Xuất báo cáo cần kết nối máy chủ thật, không dùng được khi đang xem dữ liệu mẫu.',
    scopeLabel: 'Phạm vi nội dung',
    scopeSummary: 'Chỉ số liệu tổng hợp',
    scopeSummaryHelp: 'Chỉ các thẻ số liệu tổng hợp',
    scopeDetailed: 'Tổng hợp và chi tiết gói tour',
    scopeDetailedHelp:
      'Gồm số liệu tổng hợp và chi tiết đầy đủ từng tour',
    exportBtn: 'Xuất tệp',
    exportingBtn: 'Đang tạo tệp…',
    cancelBtn: 'Hủy',
    closeBtn: 'Đóng',
    queuedTitle: 'Đã đưa vào hàng đợi',
    queuedDesc:
      'Báo cáo lớn đang được tạo ở chế độ nền. Khi xong, hãy xem ở Lịch sử xuất bên dưới.',
  },

  exportHistory: {
    title: 'Lịch sử xuất',
    subtitle: 'Các báo cáo doanh thu đã xuất gần đây, mới nhất ở trên.',
    refreshBtn: 'Làm mới lịch sử',
    colRequested: 'Thời điểm yêu cầu',
    colStatus: 'Trạng thái',
    colExpires: 'Hết hạn',
    colActions: 'Thao tác',
    statusQueued: 'Đang chờ',
    statusProcessing: 'Đang xử lý',
    statusReady: 'Sẵn sàng',
    statusFailed: 'Thất bại',
    statusExpired: 'Đã hết hạn',
    downloadBtn: 'Tải xuống',
    downloadingBtn: 'Đang tải xuống…',
    retryBtn: 'Thử lại',
    empty: 'Chưa có tệp nào. Dùng nút Xuất báo cáo ở trên để tạo.',
  },

  // The UC-46 "available balance" / settlement-months / payout-request-history sections were
  // removed along with that model (DAILY-PAYOUT-TRANSFER). Only the beneficiary bank account
  // block remains; the new model's settlement history lives in a separate feature
  // (src/features/operator/payout-settlements), not this finance workspace resource file.
  payouts: {
    title: 'Tài khoản ngân hàng nhận tiền',
    subtitle: 'Quản lý tài khoản nhận các khoản đối soát tự động hằng ngày.',
    demoNoticeTitle: 'Đang bật chế độ đối soát thử nghiệm',
    demoNoticeDesc:
      'Tài khoản bên dưới là dữ liệu mẫu để kiểm thử. Thay đổi ở chế độ thử không được lưu lên hệ thống thật.',

    bank: {
      title: 'Tài khoản ngân hàng nhận tiền',
      subtitle: 'Tài khoản được cấu hình để nhận tiền đối soát tự động.',
      accountHolder: 'Chủ tài khoản',
      bankName: 'Ngân hàng',
      accountNumber: 'Số tài khoản',
      notSet: 'Chưa thiết lập',
      editBtn: 'Sửa thông tin ngân hàng',
      saveBtn: 'Lưu thông tin ngân hàng',
      cancelBtn: 'Hủy',
      savedSuccess: 'Đã cập nhật tài khoản nhận tiền.',
      accountNumberPlaceholder: 'Nhập số tài khoản mới',
    },
  },

  messages: {
    MSG01: 'Vui lòng điền đầy đủ các trường bắt buộc.',
    MSG29: 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.',
    MSG115: 'Đã tạo báo cáo doanh thu.',
    MSG116: 'Đã xuất báo cáo doanh thu.',
    MSG117: 'Không tạo được tệp xuất. Vui lòng thử lại.',
    MSG126: 'Không có quyền truy cập. Bạn chỉ xem và quản lý được dữ liệu tài chính của các gói tour của mình.',
    MSG127: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.',
    MSG128: 'Không có dữ liệu tài chính phù hợp điều kiện đã chọn.',
    MSG129: 'Thao tác thành công.',
    MSG106: 'Việc tải xuống bị gián đoạn. Tệp vẫn còn trong lịch sử xuất.',
    PENDING_BE_INTEGRATION:
      'Dịch vụ tài chính và đối soát đang chờ kết nối máy chủ. Hệ thống không tự tạo số liệu tài chính.',
    BACKEND_INTEGRATION_PENDING: 'Đang chờ kết nối máy chủ',
    DEMO_ASYNC_EXPORT_SIMULATION:
      'Đây chỉ là mô phỏng giao diện: không có tác vụ xuất nền và sẽ không gửi thông báo. Xuất bất đồng bộ thật đang chờ kết nối máy chủ.',
  },
} as const;
