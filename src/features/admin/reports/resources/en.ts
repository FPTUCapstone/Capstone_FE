export const statisticalReportsEn = {
  metadata: {
    title: 'Báo cáo thống kê – Quản trị TripMate',
    description:
      'Tạo và xuất báo cáo thống kê nền tảng cho các kỳ đã chốt.',
  },
  navigation: {
    brandAriaLabel: 'TripMate Admin Dashboard',
    navAriaLabel: 'Admin navigation',
    dashboard: 'Dashboard',
    tourReviews: 'Tour Reviews',
    statisticalReports: 'Báo cáo thống kê',
    algorithmSettings: 'Algorithm Settings',
    auditLogs: 'Audit Logs',
    securityLabel: 'Security',
    securityTitle: 'Change administrator password',
    logoutError: 'Unable to sign out of the administration workspace. Please try again.',
  },
  accessDenied: {
    eyebrow: 'Administrator Access Only',
    title: 'Access Restricted',
    message: 'You do not have permission to access this function.',
    detail:
      'Only a verified active Administrator session may generate and export platform statistical reports.',
    unverifiedSessionNotice:
      'Your administration session could not be verified against the Backend authentication boundary. Please sign in again with an active Administrator account.',
    returnToSignIn: 'Return to Administrator Sign In',
    returnToDashboard: 'Return to Workspace',
  },
  header: {
    eyebrow: 'Quản trị và phân tích nền tảng',
    title: 'Báo cáo thống kê',
    subtitle:
      'Tạo và xuất số liệu thống kê tổng hợp của TripMate cho các kỳ đã đóng.',
    timezoneBadge: 'Múi giờ: Việt Nam (dd/MM/yyyy)',
    currencyBadge: 'Đơn vị tiền tệ: VND',
  },
  modeBanner: {
    demoModeHeading: 'Non-Production Demo Fixture Workspace (?demo=1)',
    productionBadge: 'LIVE CLOSED-PERIOD DATA',
  },
  criteriaForm: {
    sectionTitle: 'Tiêu chí và kỳ báo cáo',
    sectionDescription:
      'Chọn loại báo cáo, kỳ đã đóng và bộ lọc nếu cần, sau đó chọn Tạo báo cáo.',
    reportTypeLegend: 'Loại báo cáo (bắt buộc)',
    reportTypeSelectLabel: 'Loại báo cáo',
    reportTypePlaceholder: 'Chọn loại báo cáo…',
    periodGranularityLegend: 'Đơn vị kỳ báo cáo (bắt buộc)',
    periodSelectLabel: 'Kỳ báo cáo (bắt buộc)',
    periodPlaceholder: 'Chọn kỳ báo cáo…',
    optionalFiltersHeading: 'Bộ lọc tùy chọn',
    operatorFilterLabel: 'Đơn vị điều hành tour',
    destinationFilterLabel: 'Điểm đến',
    bookingTypeFilterLabel: 'Loại đặt chỗ',
    generateButton: 'Tạo báo cáo',
    cancelButton: 'Hủy',
    draftModifiedNotice:
      'Tiêu chí đã thay đổi. Chọn Tạo báo cáo để cập nhật kết quả bên dưới.',
    draftResetAnnouncement:
      'Đã khôi phục bộ tiêu chí áp dụng gần nhất.',
    simulationHeading: 'Demo Failure Simulation Controls',
    simulateGenerationErrorLabel: 'Simulate system/network failure on next Generate Report',
    simulateExportErrorLabel: 'Simulate file generation failure on next Export',
  },
  reportTypes: {
    USER_GROWTH: {
      label: 'Tăng trưởng người dùng',
      description: 'Số đăng ký mới và tài khoản đã xác minh đang hoạt động, theo nhóm du khách và đơn vị điều hành tour.',
    },
    BOOKING_VOLUME: {
      label: 'Số lượng đặt chỗ',
      description: 'Các đơn đặt tour và dịch vụ đã hoàn tất, đã xác nhận hoặc đã hoàn tiền.',
    },
    PLATFORM_REVENUE: {
      label: 'Doanh thu nền tảng',
      description:
        'Giá trị đơn đã xác nhận và đã hoàn tất sau khi trừ các khoản hoàn tiền đã ghi nhận, tính bằng VND.',
    },
    OPERATOR_PERFORMANCE: {
      label: 'Hiệu quả của đơn vị điều hành tour',
      description: 'Số chuyến đã hoàn tất, tỷ lệ hoàn thành và giá trị đặt chỗ ròng theo đối tác.',
    },
    DESTINATION_POPULARITY: {
      label: 'Mức độ phổ biến của điểm đến',
      description: 'Các điểm đến được ghé thăm nhiều, số lượt xuất hiện trong lịch trình và nhu cầu đã xác nhận.',
    },
  },
  granularities: {
    CLOSED_MONTH: 'Tháng đã đóng',
    CLOSED_QUARTER: 'Quý đã đóng',
    CLOSED_YEAR: 'Năm đã đóng',
  },
  periods: {
    production: {
      '2026-09': 'September 2026 (01/09/2026 – 30/09/2026)',
      '2026-08': 'August 2026 (01/08/2026 – 31/08/2026)',
      '2026-07': 'July 2026 (01/07/2026 – 31/07/2026)',
      '2026-Q3': 'Q3 2026 (01/07/2026 – 30/09/2026)',
      '2026-Q2': 'Q2 2026 (01/04/2026 – 30/06/2026)',
      '2025': 'FY 2025 (01/01/2025 – 31/12/2025)',
      '2024': 'FY 2024 (01/01/2024 – 31/12/2024)',
    },
    demo: {
      '2026-09': 'September 2026 (01/09/2026 – 30/09/2026 • Closed Fixture)',
      '2026-08': 'August 2026 (01/08/2026 – 31/08/2026 • Closed Fixture)',
      '2026-07': 'July 2026 (01/07/2026 – 31/07/2026 • Closed Fixture)',
      '2026-10-OPEN': 'October 2026 (01/10/2026 – Present • Current Open Month Fixture)',
      '2026-Q3': 'Q3 2026 (01/07/2026 – 30/09/2026 • Closed Fixture)',
      '2026-Q2': 'Q2 2026 (01/04/2026 – 30/06/2026 • Closed Fixture)',
      '2026-Q4-OPEN': 'Q4 2026 (01/10/2026 – Present • Current Open Quarter Fixture)',
      '2025': 'FY 2025 (01/01/2025 – 31/12/2025 • Closed Fixture)',
      '2024': 'FY 2024 (01/01/2024 – 31/12/2024 • Closed Fixture)',
      '2026-OPEN': 'FY 2026 (01/01/2026 – Present • Current Open Year Fixture)',
    },
  },
  units: {
    vndSuffix: 'VND',
  },
  filters: {
    allOperatorsLabel: 'Tất cả đơn vị điều hành tour',
    allDestinationsLabel: 'Tất cả điểm đến',
    loadErrorMessage:
      'Tour Operator and Destination options could not be loaded. Only "All" is available until they load.',
    demoOperators: {
      'OP-101': 'Central Heritage Journeys',
      'OP-102': 'Danang Coastal Expeditions',
      'OP-103': 'Highland Eco Trails',
      'OP-104': 'Mekong Artisan Tours (Zero Activity Period)',
    },
    demoDestinations: {
      'DEST-DAD': 'Da Nang',
      'DEST-HOI': 'Hoi An',
      'DEST-HUE': 'Hue',
      'DEST-DLI': 'Da Lat',
      'DEST-VCS': 'Con Dao (No Recorded Activity)',
    },
    bookingTypes: {
      ALL: 'Tất cả loại đặt chỗ',
      TOUR_PACKAGE: 'Đặt tour',
      COMMERCIAL_SERVICE: 'Đặt dịch vụ',
    },
  },
  validation: {
    requiredField: 'Trường này là bắt buộc.',
    openPeriodRejected:
      'Kỳ đã chọn chưa chốt. Hãy chọn kỳ đã chốt để tạo và xuất báo cáo.',
  },
  states: {
    idleTitle: 'Sẵn sàng tạo báo cáo',
    idleDescription:
      'Configure your report type, closed period, and optional filters above, then select Generate Report to view aggregated summary figures and charts.',
    periodsLoadError: 'Không thể tải các kỳ báo cáo đã chốt.',
    generatingAnnouncement: 'Đang tạo báo cáo cho kỳ đã chốt.',
    generatedAnnouncement: 'Đã tạo báo cáo thống kê.',
    loadingTitle: 'Đang tạo báo cáo',
    loadingDescription:
      'TripMate đang tải dữ liệu đã chốt của kỳ báo cáo.',
    noDataTitle: 'Không có dữ liệu thống kê',
    noDataMessage: 'Không có dữ liệu phù hợp với tiêu chí đã chọn.',
    noDataDescription:
      'Your selected report type, closed period, and filters remain preserved above so you can adjust your filter scope and generate again.',
    generationErrorTitle: 'Không thể tổng hợp báo cáo',
    generationErrorMessage:
      'TripMate tạm thời chưa xử lý được yêu cầu. Vui lòng kiểm tra kết nối và thử lại.',
    retryGenerateButton: 'Thử tạo báo cáo lại',
  },
  results: {
    appliedHeaderTitle: 'Kết quả báo cáo',
    demoWatermarkBadge: 'DEMO STATISTICAL DATASET',
    appliedCriteriaSummaryLabel: 'Phạm vi báo cáo',
    appliedPeriodPrefix: 'Kỳ báo cáo:',
    appliedOperatorPrefix: 'Đơn vị điều hành tour:',
    appliedDestinationPrefix: 'Điểm đến:',
    appliedBookingTypePrefix: 'Loại đặt chỗ:',
    periodWindowLabel: 'Khoảng thời gian của kỳ báo cáo',
    generatedTimestampLabel: 'Thời điểm tạo',
    summarySectionTitle: 'Số liệu tổng hợp',
    revenueFormulaTitle: 'Platform Revenue Calculation Breakdown (VND)',
    revenueFormulaNote:
      'Computed from confirmed and completed bookings, net of recorded refunds in the closed-period snapshot.',
    confirmedGrossLabel: 'Confirmed Bookings Gross',
    completedGrossLabel: 'Completed Bookings Gross',
    recordedRefundsLabel: 'Less Recorded Refunds',
    netPlatformRevenueLabel: 'Net Platform Revenue',
    chartSectionTitle: 'Phân bố theo nhóm',
    chartSvgAriaLabel: 'Horizontal bar chart of report segments, sized by share of the period total',
    shareOfTotalSuffix: 'of period total',
  },
  reportTemplates: {
    emptyTableHeaders: [
      'Segment',
      'Primary Metric',
      'Secondary Metric',
      'Status / Share',
    ] as const,
    PLATFORM_REVENUE: {
      chartUnitLabel: 'Net Revenue (VND)',
      tableHeaders: [
        'Revenue Segment',
        'Confirmed + Completed Gross (VND)',
        'Recorded Refunds (VND)',
        'Net Revenue (VND)',
      ] as const,
      segmentSecondaryLabel: 'Confirmed + Completed Net',
      segments: {
        culturalHeritage: 'Cultural & Heritage Tours',
        coastalIsland: 'Coastal & Island Packages',
        highlandEco: 'Highland & Eco Experiences',
      },
      metrics: {
        netPlatformRevenue: {
          label: 'Net Platform Revenue',
          contextNote: 'Confirmed + Completed bookings minus recorded refunds (Demo)',
        },
        confirmedGross: {
          label: 'Confirmed Bookings Gross',
          contextNote: 'Verified confirmed booking settlements in period',
        },
        completedGross: {
          label: 'Completed Bookings Gross',
          contextNote: 'Fulfilled completed trip and tour settlements',
        },
        recordedRefunds: {
          label: 'Recorded Refunds Deducted',
          contextNote: 'Processed traveler refund deductions in period',
        },
      },
    },
    USER_GROWTH: {
      chartUnitLabel: 'Registered Accounts',
      tableHeaders: [
        'Registration Channel',
        'New Accounts',
        'Verified Active Accounts',
        'Period Share',
      ] as const,
      segmentSecondaryLabel: 'Verified Accounts',
      segments: {
        directWeb: 'Direct Web Registrations',
        mobileApp: 'Mobile App Registrations',
        partnerReferral: 'Partner & Referral Sign-Ups',
      },
      metrics: {
        totalNewAccounts: {
          label: 'Total New Registrations',
          contextNote: 'Combined Traveler and Tour Operator sign-ups (Demo)',
        },
        newTravelers: {
          label: 'New Traveler Accounts',
          contextNote: 'Registered travelers during closed period',
        },
        newOperators: {
          label: 'New Tour Operator Accounts',
          contextNote: 'Partner onboarding registrations in period',
        },
        verifiedActive: {
          label: 'Verified Active Accounts',
          contextNote: 'Completed email verification and active status',
        },
      },
    },
    BOOKING_VOLUME: {
      chartUnitLabel: 'Bookings Count',
      tableHeaders: [
        'Booking Status Category',
        'Booking Count',
        'Associated Value (VND)',
        'Settlement State',
      ] as const,
      segments: {
        completed: 'Completed Bookings',
        confirmed: 'Confirmed Bookings',
        cancelledRefunded: 'Cancelled & Refunded',
      },
      settlementStates: {
        fulfilled: 'Fulfilled',
        activeConfirmed: 'Active Confirmed',
        refundRecorded: 'Refund Recorded',
      },
      metrics: {
        totalBookings: {
          label: 'Total Recorded Bookings',
          contextNote: 'All booking transactions in closed period (Demo)',
        },
        completedBookings: {
          label: 'Completed Bookings',
          contextNote: 'Fulfilled departures and services',
        },
        confirmedBookings: {
          label: 'Confirmed Bookings',
          contextNote: 'Paid and scheduled confirmed bookings',
        },
        settledBookingValue: {
          label: 'Net Settled Booking Value',
          contextNote: 'Net VND booking value after refunds',
        },
      },
    },
    OPERATOR_PERFORMANCE: {
      chartUnitLabel: 'Net Settled Volume (VND)',
      tableHeaders: [
        'Đơn vị điều hành tour',
        'Fulfilled Departures',
        'Completion Rate',
        'Net Settled Volume (VND)',
      ] as const,
      completionSuffix: 'Completion',
      segments: {
        op101: 'Central Heritage Journeys',
        op102: 'Danang Coastal Expeditions',
        op103: 'Highland Eco Trails',
      },
      metrics: {
        activeOperators: {
          label: 'Evaluated Tour Operators',
          contextNote: 'Approved operators included in report scope (Demo)',
        },
        fulfilledDepartures: {
          label: 'Fulfilled Tour Departures',
          contextNote: 'Departures completed without operational incident',
        },
        completionRate: {
          label: 'Average Completion Rate',
          contextNote: 'Ratio of completed to scheduled departures',
        },
        operatorNetRevenue: {
          label: 'Net Settled Tour Volume',
          contextNote: 'Confirmed + Completed bookings net of refunds',
        },
      },
    },
    DESTINATION_POPULARITY: {
      chartUnitLabel: 'Completed Traveler Visits',
      tableHeaders: [
        'Điểm đến',
        'Completed Visits',
        'Itinerary Inclusions',
        'Associated Net Revenue (VND)',
      ] as const,
      segments: {
        daNang: 'Da Nang',
        hoiAn: 'Hoi An',
        hue: 'Hue',
        daLat: 'Da Lat',
      },
      metrics: {
        completedVisits: {
          label: 'Completed Traveler Visits',
          contextNote: 'Verified completed trip visits across POIs (Demo)',
        },
        itineraryInclusions: {
          label: 'Itinerary POI Inclusions',
          contextNote: 'Times destination POIs were scheduled in itineraries',
        },
        topDestination: {
          label: 'Leading Destination',
          contextNote: 'Highest combined booking and itinerary share',
        },
        associatedRevenue: {
          label: 'Associated Net Booking Value',
          contextNote: 'Confirmed + Completed bookings net of refunds',
        },
      },
    },
  },
  exportArtifact: {
    fileNamePrefix: 'DEMO-TripMate',
    watermarkHeader: '[DEMO FIXTURE EXPORT — NOT PRODUCTION ACCOUNTING DATA]',
    reportTypePrefix: 'Loại báo cáo',
    closedPeriodPrefix: 'Closed Period',
    appliedFiltersPrefix: 'Applied Filters',
    operatorKeyLabel: 'Operator',
    destinationKeyLabel: 'Điểm đến',
    bookingTypeKeyLabel: 'BookingType',
    exportFormatPrefix: 'Định dạng xuất',
    exportedDatePrefix: 'Exported Date (Asia/Ho_Chi_Minh)',
    sectionDivider: '---',
    columnSeparator: ' | ',
    auditRecordPrefix: 'DEMO Audit Record: StatisticalReportExported',
    auditPreviewPrefix: 'DEMO Preview Record: StatisticalReportPreviewed',
    auditReportTypeKey: 'ReportType',
    auditPeriodKey: 'Period',
    auditFormatKey: 'Format',
    auditDateKey: 'Date',
  },
  exportPanel: {
    sectionTitle: 'Xuất báo cáo thống kê',
    sectionDescription:
      'Tải báo cáo kỳ đã chọn dưới dạng CSV hoặc Excel. Tệp xuất dùng cùng bộ dữ liệu với báo cáo đang hiển thị.',
    formatLegend: 'Định dạng xuất',
    formatSelectLabel: 'Định dạng xuất',
    formats: {
      CSV: 'CSV (.csv)',
      EXCEL: 'Excel (.xlsx)',
    },
    exportButton: 'Xuất báo cáo',
    previewButton: 'Preview Format Scope',
    retryExportButton: 'Thử xuất lại',
    disabledNoGeneratedReportReason:
      'Hãy tạo báo cáo cho kỳ đã đóng và có dữ liệu trước khi xuất.',
    exportSuccessTitle: 'Đã bắt đầu tải báo cáo',
    exportSuccessMessage:
      'The CSV statistical report file has been generated from the currently displayed result and downloaded to your device.',
    previewOnlyTitle: 'Demo Preview Only',
    previewOnlyMessage:
      'Demo mode does not generate an Excel file. No file download was initiated; select CSV (.csv) to download a real file in Demo mode.',
    previewOnlyBadge: 'PREVIEW ONLY — NO FILE DOWNLOADED',
    exportErrorTitle: 'Không thể tạo tệp báo cáo',
    exportErrorMessage:
      'Chưa tạo được tệp báo cáo. Vui lòng thử xuất lại.',
    demoFileBadge: 'DEMO CSV DOWNLOAD — NOT PRODUCTION ACCOUNTING DATA',
    fileNameLabel: 'Tệp đã tải',
    targetFormatLabel: 'Requested Demo Format',
    auditEntryLabel: 'Recorded Audit Log Preview',
    previewHeading: 'Exported File Content Preview',
  },
} as const;
