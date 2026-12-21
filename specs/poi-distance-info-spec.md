# Spec: Bỏ dẫn đường, bản đồ POI chỉ để biết khoảng cách (Web)

- Ngày: 21/12/2026
- Thay phần "dẫn đường" trong `specs/poi-directions-web-spec.md` (FE#352). Phần xem tuyến được giữ và mở rộng.
- Quyết định của chủ đồ án (21/12/2026, sau khi thử trên production thấy màn dẫn đường không hiện bản đồ):
  - Bỏ dẫn đường trên Web và Mobile. Bản đồ chỉ để người dùng biết nơi đó xa bao nhiêu.
  - Giữ tuyến đường thật của Mapbox trên bản đồ.
  - Bổ sung: thời gian của mọi phương tiện cùng lúc và giờ đến dự kiến nếu đi ngay.
  - Không giữ cảnh báo giờ cấm xe phố cổ Hội An.

## Phạm vi

1. Xóa nút "Bắt đầu dẫn đường", màn dẫn đường toàn màn hình (`PoiNavigationDialog`), xử lý `?navigate=1`
   và lời mời đăng nhập để dẫn đường. Liên kết cũ có `?navigate=1` mở trang chi tiết như thường.
2. Khung dưới bản đồ đổi tên thành "Khoảng cách đến đây". Nút "Xem khoảng cách từ vị trí của tôi".
   Nút đầu trang "Chỉ đường" đổi thành "Xem khoảng cách" (vẫn cuộn tới bản đồ và tự tính).
3. Sau khi lấy được vị trí, tính song song 2 tuyến Mapbox: đi bộ và lái xe. Xe máy dùng chung đường ô tô
   (Mapbox không có hồ sơ xe máy) nên gộp một dòng "Xe máy / Ô tô".
   Mỗi dòng: quãng đường · thời gian · "đến khoảng HH:mm" (giờ Việt Nam, tính từ lúc nhận kết quả).
4. Bấm một dòng thì bản đồ vẽ tuyến của phương tiện đó. Mặc định "Xe máy / Ô tô"; nếu tuyến này lỗi
   mà đi bộ được thì chọn đi bộ.
5. Một phương tiện lỗi thì dòng đó ghi lý do, dòng còn lại vẫn dùng được. Cả hai lỗi thì hiện thông báo
   lỗi như cũ và bản đồ không vẽ tuyến.
6. Giữ nguyên: tự tính khi quyền vị trí đã cấp và nơi đó trong 50 km (không tự hỏi quyền); xa hơn chỉ ghi
   khoảng cách đường chim bay; các thông báo lỗi định vị; nút "Xóa tuyến"; vị trí không lưu, không gửi backend.
7. Bỏ cảnh báo phố cổ Hội An (cạnh địa chỉ và trong khung) và câu "Tuyến xe máy được ước tính theo đường ô tô".
8. Không gọi Mapbox với `steps=true` nữa vì không còn hướng dẫn từng bước.

## Ngoài phạm vi

- Mobile làm ở PR riêng của repo Mobile theo cùng quyết định.
- Không đổi Backend, không migration.

## Tiêu chí nghiệm thu

- Trang `/pois/{id}` và `/pois/{id}?navigate=1` không còn chữ "dẫn đường" hay màn toàn màn hình.
- Bấm "Xem khoảng cách" (cho phép vị trí) → thấy 2 dòng có quãng đường, thời gian, giờ đến; tuyến vẽ trên bản đồ.
- Bấm dòng "Đi bộ" → bản đồ đổi sang tuyến đi bộ, không hỏi lại vị trí, không gọi Mapbox thêm.
- Khách chưa đăng nhập dùng được như người đã đăng nhập.
