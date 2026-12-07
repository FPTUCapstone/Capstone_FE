export interface DestinationHighlight {
  id: 'danang' | 'hoian' | 'hue';
  name: string;
  description: string;
  topPois: string[];
  image: string;
  imageAlt: string;
  photographer: string;
  source: string;
  license: string;
  licenseUrl: string;
}

export interface CspPresetItem {
  time: string;
  title: string;
  category: string;
  duration: string;
  openingHours: string;
  constraintNote: string;
  icon: string;
  tag: string;
}

export interface CspPreset {
  cityId: string;
  cityName: string;
  pace: string;
  totalDuration: string;
  totalPois: number;
  feasibilityScore: number;
  sunsetEvent: string;
  schedule: CspPresetItem[];
}

export interface FeatureComparison {
  feature: string;
  description: string;
  tripmate: string;
  googleMaps: string;
  tripAdvisor: string;
  klook: string;
}

export interface WeatherScenario {
  id: string;
  city: string;
  tabLabel: string;
  location: string;
  severityBadge: string;
  incidentTime: string;
  alertHeadline: string;
  weatherDetails: string;
  originalActivity: {
    time: string;
    title: string;
    description: string;
    riskLevel: string;
    badgeText: string;
  };
  reroutedActivity: {
    time: string;
    title: string;
    description: string;
    distance: string;
    indoorFeature: string;
    openingHours: string;
    safetyScore: string;
  };
  fsmLogs: {
    time: string;
    type: 'alert' | 'state' | 'engine' | 'resolved';
    message: string;
  }[];
}


export const CENTRAL_DESTINATIONS: DestinationHighlight[] = [
  {
    id: 'danang',
    name: 'Đà Nẵng',
    description: 'Bắt đầu bên bờ sông Hàn, qua cầu Rồng sang phía biển. Trên đường về, ghé chợ Cồn tìm món ăn cho bữa chiều.',
    topPois: ['Cầu Rồng', 'Bãi biển Mỹ Khê', 'Chợ Cồn'],
    image: '/images/landing/danang_dragon_bridge.jpg',
    imageAlt: 'Cầu Rồng bắc qua sông Hàn ở Đà Nẵng',
    photographer: 'Person-with-No Name',
    source: 'https://commons.wikimedia.org/wiki/File:Da_Nang_Dragon_Bridge.jpg',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
  },
  {
    id: 'hoian',
    name: 'Hội An',
    description: 'Đi bộ qua những dãy nhà vàng và Chùa Cầu trong phố cổ. Dành thêm một buổi để ghé làng mộc Kim Bồng bên kia sông Thu Bồn.',
    topPois: ['Phố cổ Hội An', 'Chùa Cầu', 'Làng mộc Kim Bồng'],
    image: '/images/landing/hoian_ancient_town.jpg',
    imageAlt: 'Phố cổ Hội An với những ngôi nhà quét vôi vàng',
    photographer: 'Steffen Schmitz',
    source: 'https://commons.wikimedia.org/wiki/File:H%E1%BB%99i_An,_Ancient_Town,_2020-01_CN-05.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    id: 'hue',
    name: 'Huế',
    description: 'Qua Ngọ Môn vào Đại Nội, rồi dành buổi chiều dạo bên sông Hương. Đây là gợi ý cho một ngày tìm hiểu kiến trúc và đời sống cố đô.',
    topPois: ['Ngọ Môn', 'Đại Nội', 'Sông Hương'],
    image: '/images/landing/hue_ngo_mon.jpg',
    imageAlt: 'Ngọ Môn nhìn từ phía trước Hoàng thành Huế',
    photographer: 'Chainwit.',
    source: 'https://commons.wikimedia.org/wiki/File:Hu%E1%BA%BF_(2024)_-_Meridian_Gate_-_Ng%E1%BB%8D_M%C3%B4n_(Ho%C3%A0ng_th%C3%A0nh_Hu%E1%BA%BF)_-_img_02.jpg',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
];

export const CSP_PRESETS: Record<string, CspPreset> = {
  danang: {
    cityId: 'danang',
    cityName: 'Đà Nẵng',
    pace: 'Cân bằng',
    totalDuration: '10.5 giờ',
    totalPois: 5,
    feasibilityScore: 98,
    sunsetEvent: 'Hoàng hôn Sơn Trà lúc 17:45 (Tối ưu điểm dừng)',
    schedule: [
      {
        time: '08:00 - 10:00',
        title: 'Danh thắng Ngũ Hành Sơn',
        category: 'Di tích & Thiên nhiên',
        duration: '2h00',
        openingHours: '07:00 - 17:30',
        constraintNote: 'Ưu tiên buổi sáng nhiệt độ mát mẻ (26°C), tránh nắng trưa.',
        icon: 'landscape',
        tag: 'Thiên nhiên',
      },
      {
        time: '10:30 - 11:30',
        title: 'Bảo tàng Điêu khắc Chăm',
        category: 'Văn hóa & Lịch sử',
        duration: '1h00',
        openingHours: '07:30 - 17:00',
        constraintNote: 'Địa điểm trong nhà có điều hòa, tối ưu trung chuyển về trung tâm.',
        icon: 'account_balance',
        tag: 'Văn hóa',
      },
      {
        time: '12:00 - 13:30',
        title: 'Ẩm thực: Mì Quảng Ếch Bếp Trang',
        category: 'Nghỉ ngơi & Ăn trưa',
        duration: '1h30',
        openingHours: '06:30 - 22:00',
        constraintNote: 'Ràng buộc thời gian ăn trưa chuẩn sinh học, buffer di chuyển 15p.',
        icon: 'restaurant',
        tag: 'Ẩm thực',
      },
      {
        time: '15:30 - 18:00',
        title: 'Bán đảo Sơn Trà & Chùa Linh Ứng',
        category: 'Ngắm cảnh & Hoàng hôn',
        duration: '2h30',
        openingHours: 'Mở cả ngày',
        constraintNote: 'Khớp khung giờ ngắm hoàng hôn biển lúc 17:45.',
        icon: 'wb_twilight',
        tag: 'Hoàng hôn',
      },
      {
        time: '19:30 - 21:00',
        title: 'Cầu Rồng & Dạo mát Bờ Đông Sông Hàn',
        category: 'Check-in biểu tượng',
        duration: '1h30',
        openingHours: 'Tự do (21h phun lửa cuối tuần)',
        constraintNote: 'Sắp xếp cuối ngày để thuận tiện kết thúc chuyến đi và di chuyển về khách sạn.',
        icon: 'attractions',
        tag: 'Về đêm',
      },
    ],
  },
  hoian: {
    cityId: 'hoian',
    cityName: 'Hội An',
    pace: 'Thong thả',
    totalDuration: '9.0 giờ',
    totalPois: 4,
    feasibilityScore: 96,
    sunsetEvent: 'Hoàng hôn Sông Hoài lúc 17:35',
    schedule: [
      {
        time: '08:30 - 10:30',
        title: 'Rừng dừa Bảy Mẫu Cẩm Thanh',
        category: 'Sinh thái & Trải nghiệm',
        duration: '2h00',
        openingHours: '07:00 - 17:30',
        constraintNote: 'Chèo thuyền thúng buổi sáng nước trong và thủy triều thuận lợi.',
        icon: 'sailing',
        tag: 'Sinh thái',
      },
      {
        time: '11:15 - 12:30',
        title: 'Bánh Mì Phượng & Cao lầu Phố Hội',
        category: 'Ẩm thực di sản',
        duration: '1h15',
        openingHours: '07:00 - 21:00',
        constraintNote: 'Điểm ăn trưa nổi tiếng cách Rừng dừa 12 phút di chuyển.',
        icon: 'fastfood',
        tag: 'Ẩm thực',
      },
      {
        time: '13:30 - 15:30',
        title: 'Làng gốm Thanh Hà',
        category: 'Làng nghề truyền thống',
        duration: '2h00',
        openingHours: '08:00 - 17:00',
        constraintNote: 'Không gian workshop râm mát, trải nghiệm tự chuốt gốm thủ công.',
        icon: 'handyman',
        tag: 'Làng nghề',
      },
      {
        time: '16:30 - 19:30',
        title: 'Phố cổ Hội An & Thả đèn Hoa Đăng Sông Hoài',
        category: 'Di sản & Ánh sáng',
        duration: '3h00',
        openingHours: 'Phố đi bộ từ 15:00',
        constraintNote: 'Khớp khung giờ phố cổ lên đèn lồng và đi thuyền thả hoa đăng.',
        icon: 'festival',
        tag: 'Di sản',
      },
    ],
  },
  hue: {
    cityId: 'hue',
    cityName: 'Cố Đô Huế',
    pace: 'Khám phá tối đa',
    totalDuration: '10.0 giờ',
    totalPois: 5,
    feasibilityScore: 97,
    sunsetEvent: 'Hoàng hôn Đồi Vọng Cảnh / Chùa Thiên Mụ lúc 17:40',
    schedule: [
      {
        time: '08:00 - 10:30',
        title: 'Quần thể Di tích Đại Nội Hoàng Thành',
        category: 'Di tích Lịch sử',
        duration: '2h30',
        openingHours: '07:00 - 17:30',
        constraintNote: 'Tham quan Ngọ Môn, Điện Thái Hòa sáng sớm tránh nhiệt độ cao.',
        icon: 'account_balance',
        tag: 'Lịch sử',
      },
      {
        time: '11:00 - 12:30',
        title: 'Bún Bò Huế Mụ Rơi & Bánh Nậm Lọc',
        category: 'Ẩm thực Cố đô',
        duration: '1h30',
        openingHours: '07:00 - 19:00',
        constraintNote: 'Trải nghiệm hương vị bản địa cách Hoàng thành 8 phút.',
        icon: 'restaurant',
        tag: 'Ẩm thực',
      },
      {
        time: '13:30 - 15:00',
        title: 'Chùa Thiên Mụ & Thuyền Rồng Sông Hương',
        category: 'Tâm linh & Danh thắng',
        duration: '1h30',
        openingHours: 'Mở cửa cả ngày',
        constraintNote: 'Hành trình thuyền rồng đón gió mát ven sông Hương.',
        icon: 'temple_buddhist',
        tag: 'Tâm linh',
      },
      {
        time: '15:30 - 17:30',
        title: 'Lăng Khải Định (Ứng Lăng)',
        category: 'Kiến trúc Cung đình',
        duration: '2h00',
        openingHours: '07:30 - 17:30',
        constraintNote: 'Chiêm ngưỡng kiến trúc khảm sành sứ độc nhất trước giờ đóng cửa.',
        icon: 'domain',
        tag: 'Kiến trúc',
      },
      {
        time: '18:30 - 20:00',
        title: 'Chợ Đêm Đông Ba & Thưởng thức Chè Cung Đình',
        category: 'Chợ truyền thống',
        duration: '1h30',
        openingHours: '06:00 - 22:00',
        constraintNote: 'Mua sắm đặc sản mắm, nón bài thơ và thử chè bột lọc heo quay.',
        icon: 'storefront',
        tag: 'Chợ đêm',
      },
    ],
  },
};

export const WEATHER_SCENARIOS: WeatherScenario[] = [
  {
    id: 'danang-storm',
    city: 'danang',
    tabLabel: 'Đà Nẵng (Mỹ Khê)',
    location: 'Bãi biển Mỹ Khê & Bán đảo Sơn Trà',
    severityBadge: 'Mưa dông lớn >14mm/h',
    incidentTime: '14:30',
    alertHeadline: '14:30 - Mưa dông lớn (14.2 mm/h) ập tới Bãi biển Mỹ Khê',
    weatherDetails: 'Gió giật cấp 6, sóng biển cao 2.5m, tầm nhìn dưới 500m. Nguy cơ sét đánh ngoài bãi cát.',
    originalActivity: {
      time: '14:30 - 16:30',
      title: 'Tắm biển & Thể thao nước Bãi biển Mỹ Khê',
      description: 'Khu vực bãi biển hở, sóng biển động mạnh, mưa xối xả. Hệ thống đánh giá tiếp tục ở ngoài trời là không an toàn.',
      riskLevel: 'Cực kỳ nguy hiểm',
      badgeText: 'Nguy cơ sấm sét bãi biển',
    },
    reroutedActivity: {
      time: '14:30 - 16:30',
      title: 'Bảo tàng Điêu khắc Chăm Đà Nẵng',
      description: 'Không gian trưng bày cổ vật Champa lớn nhất thế giới, toàn bộ phòng triển lãm có mái che kín gió, khuôn viên yên bình.',
      distance: 'Cách 1.8km (5 phút di chuyển)',
      indoorFeature: 'Không gian triển lãm trong nhà 100%',
      openingHours: 'Mở cửa đến 17:30',
      safetyScore: '100% Khô ráo & An toàn',
    },
    fsmLogs: [
      { time: '14:30:00', type: 'alert', message: 'Trạm khí tượng Sơn Trà: Ghi nhận lượng mưa 14.2 mm/h vượt ngưỡng an toàn 7 mm/h.' },
      { time: '14:30:01', type: 'state', message: 'Hệ thống tự động chuyển lịch trình sang chế độ Cảnh báo thời tiết.' },
      { time: '14:30:02', type: 'engine', message: 'Đang tìm phương án thay thế: Lọc 18 địa điểm văn hóa/triển lãm trong nhà có mái che trong bán kính 3km.' },
      { time: '14:30:03', type: 'resolved', message: 'Lựa chọn tối ưu: Bảo tàng Điêu khắc Chăm (Khô ráo, cách 1.8km, mở đến 17:30) ✓ Đã cập nhật!' },
    ],
  },
  {
    id: 'hoian-flood',
    city: 'hoian',
    tabLabel: 'Hội An (Sông Hoài)',
    location: 'Đường Bạch Đằng & Phố cổ ven sông',
    severityBadge: 'Ngập triều cường +0.4m',
    incidentTime: '15:45',
    alertHeadline: '15:45 - Triều cường dâng cao ngập tuyến đường ven Sông Hoài',
    weatherDetails: 'Thủy triều sông Thu Bồn dâng vượt báo động 1, đường đi bộ Bạch Đằng và cầu ngói bị hạn chế lưu thông.',
    originalActivity: {
      time: '15:45 - 17:30',
      title: 'Đi bộ chụp ảnh phố cổ & Thả hoa đăng ven sông Hoài',
      description: 'Mặt đường ngập nước từ 20-40cm, các hàng quán ven sông đóng cửa chống ngập, không thể thả đèn an toàn.',
      riskLevel: 'Ngập úng & Hạn chế di chuyển',
      badgeText: 'Ngập triều cường cục bộ',
    },
    reroutedActivity: {
      time: '15:45 - 17:30',
      title: 'Xưởng gốm làng Thanh Hà & Bảo tàng Đất nung',
      description: 'Khu công viên đất nung và xưởng thủ công nằm trên nền đất cao ráo, trải nghiệm tự chuốt gốm trong nhà ấm cúng.',
      distance: 'Cách 2.2km (7 phút di chuyển)',
      indoorFeature: 'Workshop có mái che & nhà trưng bày cao tầng',
      openingHours: 'Mở cửa đến 18:00',
      safetyScore: '100% Không bị ngập úng',
    },
    fsmLogs: [
      { time: '15:45:00', type: 'alert', message: 'Cảm biến thủy triều Sông Hoài: Mực nước dâng +0.42m gây ngập đường ven sông.' },
      { time: '15:45:01', type: 'state', message: 'Hệ thống tự động chuyển lịch trình sang chế độ Cảnh báo ngập úng.' },
      { time: '15:45:02', type: 'engine', message: 'Đang tìm phương án thay thế: Ưu tiên điểm thủ công truyền thống cao ráo, không bị ngập.' },
      { time: '15:45:03', type: 'resolved', message: 'Lựa chọn tối ưu: Công viên đất nung & Làng gốm Thanh Hà (Cách 2.2km, địa hình cao ráo) ✓ Đã cập nhật!' },
    ],
  },
  {
    id: 'hue-thunder',
    city: 'hue',
    tabLabel: 'Cố Đô Huế (Đại Nội)',
    location: 'Sân Đại Triều Miếu & Ngọ Môn',
    severityBadge: 'Dông sét nhiệt đới',
    incidentTime: '14:00',
    alertHeadline: '14:00 - Cảnh báo dông sét cực đoan tại Quần thể Đại Nội',
    weatherDetails: 'Đám mây đối lưu nhiệt đới phát triển nhanh trên thượng nguồn sông Hương, cảnh báo phóng điện khí quyển.',
    originalActivity: {
      time: '14:00 - 15:30',
      title: 'Tham quan sân ngoài trời Điện Thái Hòa & Kỳ Đài',
      description: 'Không gian quảng trường trống trải rất nguy hiểm khi có sấm sét, sân gạch lát cổ dễ trơn trượt.',
      riskLevel: 'Nguy cơ sét đánh ngoài trời',
      badgeText: 'Sấm sét diện rộng',
    },
    reroutedActivity: {
      time: '14:00 - 15:30',
      title: 'Bảo tàng Cổ vật Cung đình Huế (Điện Long An)',
      description: 'Tòa cung điện bằng gỗ lim cổ kính tuyệt mỹ, hệ thống thu lôi đạt chuẩn, bảo tồn hàng ngàn bảo vật triều Nguyễn.',
      distance: 'Cách 500m (Đi bộ có hành lang che)',
      indoorFeature: 'Kiến trúc gỗ lim kiên cố, hoàn toàn trong nhà',
      openingHours: 'Mở cửa đến 17:30',
      safetyScore: '100% Trú ẩn di sản an toàn',
    },
    fsmLogs: [
      { time: '14:00:00', type: 'alert', message: 'Trạm cảnh báo sấm sét Cố Đô: Phát hiện sét trong bán kính 2.5km quanh Kỳ Đài.' },
      { time: '14:00:01', type: 'state', message: 'Hệ thống tự động chuyển lịch trình sang chế độ Cảnh báo dông sét.' },
      { time: '14:00:02', type: 'engine', message: 'Đang tìm phương án thay thế: Định tuyến vào bảo tàng/cung điện kiên cố gần nhất.' },
      { time: '14:00:03', type: 'resolved', message: 'Lựa chọn tối ưu: Bảo tàng Cổ vật Cung đình Huế (Cách 500m, an toàn tuyệt đối) ✓ Đã cập nhật!' },
    ],
  },
];

export const COMPARISON_DATA: FeatureComparison[] = [
  {
    feature: 'Tự động tối ưu lịch trình 1 ngày',
    description: 'Tự động cân đối thời gian mở/đóng cửa, sự kiện hoàng hôn và khoảng cách di chuyển.',
    tripmate: 'Có (Tự động tối ưu đa ràng buộc)',
    googleMaps: 'Không (Chỉ tìm đường theo thứ tự người dùng nhập)',
    tripAdvisor: 'Không (Chỉ bookmark lưu danh sách tĩnh)',
    klook: 'Không (Chỉ bán tour đóng gói cố định)',
  },
  {
    feature: 'Cảnh báo thời tiết & Đề xuất điều chỉnh lộ trình',
    description: 'Phát hiện mưa giông (>7mm/h) hoặc thời tiết xấu, tự động đề xuất điểm tham quan trong nhà để du khách duyệt.',
    tripmate: 'Có (Chủ động phát hiện & đề xuất phương án)',
    googleMaps: 'Không (Chỉ cảnh báo tắc đường giao thông)',
    tripAdvisor: 'Không (Không hỗ trợ khi đang di chuyển)',
    klook: 'Không (Không hỗ trợ đổi điểm do thời tiết)',
  },
  {
    feature: 'Tích hợp sự kiện thiên văn (Bình minh/Hoàng hôn)',
    description: 'Thuật toán tự động sắp xếp điểm ngắm hoàng hôn khớp chính xác khung giờ vàng trong ngày.',
    tripmate: 'Có (Tích hợp tính toán thời điểm thiên văn)',
    googleMaps: 'Không hỗ trợ',
    tripAdvisor: 'Không hỗ trợ',
    klook: 'Không hỗ trợ',
  },
  {
    feature: 'Vé QR động chống giả mạo',
    description: 'Mã QR động tự làm mới định kỳ trên ứng dụng, quét check-in bằng mobile scanner của đối tác.',
    tripmate: 'Có (QR động mã hóa bảo mật)',
    googleMaps: 'Không có vé',
    tripAdvisor: 'Vé đối tác ngoài',
    klook: 'Mã QR tĩnh / PDF voucher',
  },
  {
    feature: 'Thanh toán bảo đảm & Chính sách hủy do thời tiết',
    description: 'Bảo vệ nguồn tiền du khách, hoàn trả tự động theo chính sách khi có thiên tai hoặc hủy tour khẩn cấp.',
    tripmate: 'Có (Bảo lãnh thanh toán an toàn hai chiều)',
    googleMaps: 'Không áp dụng',
    tripAdvisor: 'Quy trình đối tác ngoài',
    klook: 'Xét duyệt thủ công 7 - 14 ngày',
  },
];

export const FAQS = [
  {
    q: 'TripMate khác gì so với Google Maps hay TripAdvisor?',
    a: 'Google Maps chỉ dẫn đường theo thứ tự bạn tự nhập, còn TripAdvisor chỉ là nơi đọc đánh giá. TripMate áp dụng thuật toán tối ưu ràng buộc (CSP) để tự động sắp xếp một ngày du lịch tối ưu dựa trên giờ mở cửa của các điểm đến, thời gian di chuyển thực tế và thời điểm mặt trời lặn, đồng thời chủ động phát hiện gián đoạn thời tiết để đề xuất phương án thay thế.',
  },
  {
    q: 'Công nghệ tối ưu lịch trình giải quyết vấn đề gì cho chuyến đi?',
    a: 'Trong thực tế, du khách thường tốn nhiều giờ tra cứu để ghép lịch trình và dễ gặp sự cố: đến nơi thì bảo tàng đóng cửa, phải chạy ngược đường, hoặc bị dầm mưa lúc trưa chiều. Hệ thống tối ưu đa ràng buộc của TripMate giải quyết đồng thời các biến số về thời gian, địa điểm và nhịp độ để đưa ra phương án khả thi và thoải mái nhất.',
  },
  {
    q: 'Tính năng tự động điều chỉnh lộ trình khi thời tiết xấu hoạt động như thế nào?',
    a: 'Khi du khách đang di chuyển, hệ thống liên tục giám sát điều kiện thời tiết trên tuyến. Nếu phát hiện mưa to (>7mm/h) hoặc giông lốc có nguy cơ ảnh hưởng, hệ thống sẽ gửi cảnh báo và đề xuất các điểm tham quan văn hóa / bảo tàng / café trong nhà trong bán kính gần. Du khách toàn quyền xem xét và xác nhận có áp dụng phương án mới hay không trước khi cập nhật lịch trình.',
  },
  {
    q: 'Chính sách bảo vệ khi tour bị hủy do bão lũ thời tiết ra sao?',
    a: 'Theo chính sách bảo vệ quyền lợi du khách của TripMate, khi xảy ra thiên tai hoặc bão lũ khiến đơn vị tổ chức tour phải tuyên bố hủy chuyến khẩn cấp, hệ thống TripMate hỗ trợ kích hoạt quy trình hoàn tiền an toàn và minh bạch, bảo vệ quyền lợi của cả du khách lẫn đơn vị tổ chức.',
  },
  {
    q: 'Ứng dụng Web và Ứng dụng Mobile hỗ trợ khác nhau như thế nào?',
    a: 'TripMate hoạt động đồng bộ trên 2 nền tảng: Phiên bản Web tối ưu cho việc nghiên cứu, lập kế hoạch chi tiết trên màn hình lớn và đặt dịch vụ; trong khi Ứng dụng Di động là người bạn đồng hành hỗ trợ bản đồ ngoại tuyến, dẫn đường GPS, ví vé điện tử QR động và kết nối nhóm du lịch trên từng cung đường.',
  },
];
