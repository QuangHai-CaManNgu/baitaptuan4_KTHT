# Online Food Delivery (Microservices + Docker)

Repo này gồm:
- `frontend`: ReactJS (Vite) chạy trên nginx (port `8080`)
- `gateway`: Node.js (Express) làm API Gateway (port `3001`), proxy toàn bộ `/api/*`
- `catalog` (trong `backend/`): Node.js (Express + Mongoose) cung cấp `menu` (port `3002`)
- `auth-service`: đăng ký/đăng nhập (JWT) (port `3007`)
- `order-service`: tạo/hiển thị đơn hàng (port `3003`)
- `payment-service`: mock thanh toán (port `3004`)
- `delivery-service`: mock giao hàng (port `3005`)
- `notification-service`: lưu notification (port `3006`)
- `mongo`: chỉ chạy khi bật profile `offline`

## Chạy Offline (Mongo local container)

```powershell
docker compose --profile offline --env-file .env.offline up --build
```

Truy cập:
- Frontend: `http://localhost:8080`
- Health (gateway): `http://localhost:3001/api/health`

## Chạy Online (MongoDB Atlas)

Sửa `MONGODB_URI` trong `.env.online` thành MongoDB Atlas URI thật.

```powershell
docker compose --profile online --env-file .env.online up --build
```

Truy cập:
- Frontend: `http://localhost:8080`

## Demo luồng trên frontend

1) `Register` / `Login`
2) Chọn món (cart)
3) `Place order (payment + delivery)` để gọi lần lượt:
   - `POST /api/orders`
   - `POST /api/payments`
   - `POST /api/deliveries`

## Ghi chú

- `VITE_API_URL` được “bake” vào frontend khi build image.
- Tất cả service đều yêu cầu `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_TOKEN` (được cung cấp qua `.env.*` + compose).
- Trong repo có `env.example` để bạn copy và tạo `.env.offline`/`.env.online` (vì `.env.*` bị bỏ qua khi commit).

