"""Solicita um certificado DNS-01 exclusivo para a bancada, sem publicar o portal."""
from datetime import datetime, timedelta
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / "capport-acme-deps"))
from acme import challenges, client, errors, messages
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.x509.oid import NameOID
import josepy as jose

DOMAIN = "bancada-flashwifi.sevenservicos-ap.com.br"
DIRECTORY = "https://acme-v02.api.letsencrypt.org/directory"


def private_key(path, create):
    if path.is_file():
        return serialization.load_pem_private_key(path.read_bytes(), password=None)
    key = create()
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ))
    return key


def open_account(account_key_path):
    accepted = False
    if not account_key_path.exists():
        print("Nova conta ACME Let's Encrypt. Consulte https://letsencrypt.org/repository/.", flush=True)
        if input("Após autorizar os termos, digite ACEITAR-ACME: ").strip() != "ACEITAR-ACME":
            raise SystemExit("Cadastro cancelado.")
        accepted = True
    key = private_key(account_key_path, lambda: rsa.generate_private_key(public_exponent=65537, key_size=2048))
    net = client.ClientNetwork(jose.JWKRSA(key=key), user_agent="FlashWiFi-Bancada", timeout=20)
    directory = client.ClientV2.get_directory(DIRECTORY, net)
    acme = client.ClientV2(directory, net)
    try:
        acme.new_account(messages.NewRegistration.from_data(only_return_existing=True))
    except errors.ConflictError as found:
        acme.query_registration(messages.RegistrationResource(body=messages.Registration(), uri=found.location))
    except messages.Error as error:
        if error.typ != "urn:ietf:params:acme:error:accountDoesNotExist":
            raise
        if not accepted:
            print("A chave ACME local ainda não tem uma conta registrada.", flush=True)
            if input("Após autorizar os termos, digite ACEITAR-ACME: ").strip() != "ACEITAR-ACME":
                raise SystemExit("Cadastro cancelado.")
        acme.new_account(messages.NewRegistration.from_data(terms_of_service_agreed=True))
    return acme


def main():
    folder = Path(os.environ["LOCALAPPDATA"]) / "FlashWiFi" / "AcmeBancada"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "portal-fullchain.pem"
    if target.exists():
        raise SystemExit("Já existe um certificado nesta pasta. Confira antes de renovar.")
    acme = open_account(folder / "account.pem")
    key = private_key(folder / "portal-key.pem", lambda: ec.generate_private_key(ec.SECP256R1()))
    csr = (x509.CertificateSigningRequestBuilder()
           .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, DOMAIN)]))
           .add_extension(x509.SubjectAlternativeName([x509.DNSName(DOMAIN)]), critical=False)
           .sign(key, hashes.SHA256()))
    order = acme.new_order(csr.public_bytes(serialization.Encoding.PEM))
    pending = []
    for authorization in order.authorizations:
        if authorization.body.status == messages.STATUS_VALID:
            continue
        challenge = next(ch for ch in authorization.body.challenges if isinstance(ch.chall, challenges.DNS01))
        response, validation = challenge.response_and_validation(acme.net.key)
        print("TXT_NOME=" + challenge.chall.validation_domain_name(DOMAIN), flush=True)
        print("TXT_VALOR=" + validation, flush=True)
        pending.append((challenge, response))
    if pending and input("Após confirmar o TXT público, digite VALIDAR: ").strip() != "VALIDAR":
        raise SystemExit("Validação cancelada.")
    for challenge, response in pending:
        acme.answer_challenge(challenge, response)
    issued = acme.poll_and_finalize(order, datetime.now()+timedelta(minutes=3))
    leaf = x509.load_pem_x509_certificate(issued.fullchain_pem.encode("ascii"))
    names = leaf.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    if names.get_values_for_type(x509.DNSName) != [DOMAIN]:
        raise RuntimeError("A emissão não corresponde ao nome exclusivo da bancada")
    if leaf.public_key().public_numbers() != key.public_key().public_numbers():
        raise RuntimeError("A emissão não corresponde à chave local")
    with target.open("x", encoding="ascii") as stream:
        stream.write(issued.fullchain_pem)
    print("CERTIFICADO_EMITIDO=" + DOMAIN, flush=True)
    print("VALIDO_ATE=" + str(leaf.not_valid_after_utc), flush=True)


if __name__ == "__main__":
    main()
