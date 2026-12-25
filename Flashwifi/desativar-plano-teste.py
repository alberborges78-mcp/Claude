#!/usr/bin/env python3
"""Desativa o plano 'Teste de 5 minutos' no banco D1 do Cloudflare Worker.

Uso:
    python desativar-plano-teste.py [--dry-run]

Requer .env com:
    FLASH_WORKER_URL (ex: https://flashwifi-api-homologacao.alberborges78.workers.dev)
"""
import json
import os
import sys
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DRY_RUN = "--dry-run" in sys.argv

def log(msg, success=True):
    prefix = "[OK]" if success else "[FALHA]"
    print(f"{prefix} {msg}", flush=True)

def main():
    print("=" * 60)
    print("FlashWifi - Desativar Plano de Teste")
    print("=" * 60)
    if DRY_RUN:
        print("[MODO DRY-RUN - nenhuma alteracao sera aplicada]\n")

    worker_url = os.environ.get("FLASH_WORKER_URL", "").rstrip("/")
    if not worker_url:
        print("[FALHA] FLASH_WORKER_URL nao definida no .env", flush=True)
        sys.exit(1)

    # Busca todos os planos
    try:
        req = Request(f"{worker_url}/admin/api/plans", method="GET")
        with urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read())
            plans = data.get("plans", [])
    except HTTPError as e:
        log(f"Erro ao buscar planos: HTTP {e.code}", success=False)
        sys.exit(1)
    except Exception as e:
        log(f"Erro de conexao: {type(e).__name__}: {e}", success=False)
        sys.exit(1)

    log(f"Encontrados {len(plans)} planos")

    # Identifica o plano de teste
    test_plan = None
    for plan in plans:
        name = plan.get("name", "").lower()
        duration = plan.get("duration_seconds", 0)
        # Busca por "teste" no nome OU duração de 300 segundos (5 minutos)
        if "teste" in name or duration == 300:
            test_plan = plan
            break

    if not test_plan:
        log("Plano de teste nao encontrado (ja desativado?)", success=True)
        sys.exit(0)

    plan_id = test_plan.get("id")
    plan_name = test_plan.get("name")
    plan_duration = test_plan.get("duration_seconds")
    plan_active = test_plan.get("active")

    print(f"\nPlano encontrado:")
    print(f"  ID: {plan_id}")
    print(f"  Nome: {plan_name}")
    print(f"  Duracao: {plan_duration}s ({plan_duration // 60} minutos)")
    print(f"  Ativo: {'sim' if plan_active == 1 else 'nao'}")

    if plan_active != 1:
        log(f"Plano '{plan_name}' ja esta desativado", success=True)
        sys.exit(0)

    # Desativa o plano
    log_action = "[DRY-RUN] Desativaria" if DRY_RUN else "Desativando"
    print(f"\n{log_action} plano '{plan_name}'...")

    if not DRY_RUN:
        try:
            body = json.dumps({"active": False}).encode()
            req = Request(
                f"{worker_url}/admin/api/plans/{plan_id}",
                data=body,
                method="PATCH",
                headers={"Content-Type": "application/json"},
            )
            with urlopen(req, timeout=10) as resp:
                result = json.loads(resp.read())
                updated_plan = result.get("plan", {})
                if updated_plan.get("active") == 0:
                    log(f"Plano '{plan_name}' desativado com sucesso")
                else:
                    log("Plano ainda aparece como ativo apos update", success=False)
                    sys.exit(1)
        except HTTPError as e:
            log(f"Erro ao desativar plano: HTTP {e.code}", success=False)
            sys.exit(1)
        except Exception as e:
            log(f"Erro de conexao: {type(e).__name__}: {e}", success=False)
            sys.exit(1)

    print("\n" + "=" * 60)
    print("[OK] Concluido!")
    print("  Recarregue o portal para ver a mudanca.")
    print("=" * 60)

if __name__ == "__main__":
    main()