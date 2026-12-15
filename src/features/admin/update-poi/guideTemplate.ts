import { getPoiCategoryLabel } from '@/features/public/pois/utils/poiCategoryVisuals';

// These prompts are for editors only. They never populate a POI.
const templates = new Map<string, [string, string]>([
  ['Bãi biển', ['access', 'Lối xuống công cộng, bãi xe, tắm tráng và giờ cứu hộ cần nguồn riêng.']],
  ['Ẩm thực', ['prices', 'Phân biệt giá mỗi món và mức chi tiêu theo người. Kiểm tra giờ phục vụ từng buổi.']],
  ['Danh lam & Di sản', ['access', 'Xác nhận cổng, điểm con và vé liên tuyến để tránh tính phí hai lần.']],
  ['Bảo tàng', ['bestTimes', 'Kiểm tra giờ nhận khách cuối, triển lãm ngắn hạn và quy định chụp ảnh.']],
  ['Lưu trú', ['amenities', 'Nêu giờ nhận và trả phòng. Giá theo đêm lấy từ dịch vụ lưu trú.']],
  ['Văn hóa', ['rules', 'Xác nhận trang phục, nghi thức và khu vực được tham quan.']],
  ['Thiên nhiên', ['access', 'Kiểm tra tình trạng tuyến, địa hình, mùa mở cửa và điểm nghỉ.']],
  ['Mua sắm', ['bestTimes', 'Phân biệt giờ chợ và giờ quầy. Xác nhận cách thanh toán và thời gian nhận hàng.']],
  ['Giáo dục', ['access', 'Xác nhận cổng, thủ tục đăng ký và khu vực đón khách.']],
  ['Kiến trúc', ['highlights', 'Nêu đặc điểm kiến trúc, điểm quan sát và phạm vi được vào.']],
  ['Lịch sử', ['highlights', 'Đối chiếu niên đại, tên cũ và quy tắc tưởng niệm.']],
  ['Giao thông', ['access', 'Xác nhận hướng đi, bến, điểm mua vé và hạn của lịch chạy.']],
  ['Thư giãn', ['activities', 'Xác minh thời lượng, giá mỗi gói và yêu cầu đặt chỗ.']],
  ['Giải trí', ['bestTimes', 'Kiểm tra suất diễn, hạng ghế, ngôn ngữ và ngày kết thúc.']],
  ['Điểm tham quan thiên nhiên', ['access', 'Kiểm tra đường từ cổng, giờ vào cuối, vé phụ và phương tiện nối chuyến.']],
  ['Công viên chủ đề', ['activities', 'Nêu phân khu, chiều cao giới hạn, thời gian bảo trì và vé combo.']],
  ['Thể thao', ['activities', 'Phân biệt khán giả và người chơi, phí sân theo giờ và thuê dụng cụ.']],
  ['Công viên nước', ['rules', 'Xác nhận quy định trang phục, giới hạn theo trò và tiền cọc tủ đồ.']],
  ['Thuê xe', ['prices', 'Kiểm tra điểm giao nhận, kỳ thuê, cọc và hạn mức quãng đường.']],
]);

export function guideTemplate(name: string) {
  return templates.get(name) ?? templates.get(getPoiCategoryLabel(name));
}
