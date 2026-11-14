// Kiểm chứng thuật toán ký URL (AWS Signature V4) bằng VÍ DỤ CHÍNH THỨC trong tài liệu AWS S3:
// "Authenticating Requests: Using Query Parameters (AWS Signature Version 4)".
// Dùng: node scripts/test-sigv4.mjs
import { presignUrl } from "../src/lib/sigv4.ts";

const url = presignUrl({
  method: "GET",
  host: "examplebucket.s3.amazonaws.com",
  path: "/test.txt",
  region: "us-east-1",
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
  expires: 86400,
  now: new Date("2013-05-24T00:00:00Z"),
});

const expected =
  "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
  "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" +
  "&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host" +
  "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404";

console.log(url === expected ? "PASS  Chữ ký trùng khớp ví dụ chính thức của AWS" : `FAIL\n  nhận được: ${url}\n  mong đợi : ${expected}`);
process.exit(url === expected ? 0 : 1);
