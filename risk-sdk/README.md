npm install @your-org/risk-sdk
import RiskSDK from "@your-org/risk-sdk";

RiskSDK.init({
  userId: "2",
  username: "viraj",
  apiKey: "abc123",
  baseUrl: "https://api.yourdomain.com"
});


or
<script src="https://unpkg.com/risk-sdk/dist/risk-sdk.umd.js"></script>

<script>
  RiskSDK.init({
    userId: "2",
    username: "viraj",
    baseUrl: "https://api.yourdomain.com",
    apiKey: "abc123"
  });
</script>




user will set 
RISK_API_KEY=abc123



use 
const { assessRisk } = require('risk-sdk');
