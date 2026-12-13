"""Attack-generator configuration. Sandbox network is the only allowed target."""
import ipaddress

SANDBOX_NETWORK = ipaddress.ip_network("172.30.0.0/24")
DVWA_HOST = "172.30.0.10"
FTP_SSH_HOST = "172.30.0.11"
DEFAULT_INTENSITY = 1  # 1-10; Phase 5 maps this to packet rate / port range
