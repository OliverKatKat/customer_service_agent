"""清掉熔断器残留状态。

背景：LLM 连续失败会打开熔断（circuit_breaker:open，60s TTL），但历史版本在 Redis 里
留下过没有 TTL 的 pybreaker:* 键；一旦降级逻辑读到它们，服务会一直返回
「【系统降级】当前 AI 思考引擎负载过高」。重启 worker 不会清这类键，需要显式清理。

用法：
    python scripts/reset_circuit_breaker.py
"""

import asyncio
import sys
from pathlib import Path

import redis.asyncio as aioredis

# 支持 `python scripts/reset_circuit_breaker.py` 直接运行（脚本目录不是仓库根）
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings  # noqa: E402

PATTERNS = ("circuit_breaker:*", "pybreaker:*", "*breaker*")


async def main() -> None:
    client = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    try:
        keys: set[str] = set()
        for pattern in PATTERNS:
            async for key in client.scan_iter(match=pattern):
                keys.add(key)

        if not keys:
            print("没有熔断器残留状态，无需清理。")
            return

        for key in sorted(keys):
            ttl = await client.ttl(key)
            print(f"  - {key} (ttl={ttl}s)")
        deleted = await client.delete(*keys)
        print(f"已清理 {deleted} 个键，熔断器回到 closed 状态。")
    finally:
        await client.aclose()


if __name__ == "__main__":
    asyncio.run(main())
