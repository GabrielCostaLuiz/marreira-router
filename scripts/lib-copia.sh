# shellcheck shell=bash
# Usado pelas cópias fora do servidor. Espera o diretório atual na raiz do repositório.
# A configuração fica no backup.env (fora do git, veja backup.env.example), separada do .env.prod para a senha não
# entrar em contêiner nenhum.

falha() {
  printf 'PAROU: %s\n' "$1" >&2
  exit 1
}

# ler ARQUIVO CHAVE: sem espaços nas pontas nem aspas duplas em volta.
ler() {
  [[ -f "$1" ]] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1 |
    sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/'
}

valor() { ler "${BACKUP_ENV:-backup.env}" "$1"; }

# A senha do backup.env ou, com BACKUP_PASSPHRASE_FILE, a de outro arquivo (lida na hora, sem cópia).
senha_da_copia() {
  local outro senha
  outro="$(valor BACKUP_PASSPHRASE_FILE)"
  if [[ -z "$outro" ]]; then
    valor BACKUP_PASSPHRASE
    return
  fi
  [[ -f "$outro" ]] || falha "BACKUP_PASSPHRASE_FILE aponta para um arquivo que não existe: $outro"
  senha="$(ler "$outro" BACKUP_PASSPHRASE)"
  [[ -n "$senha" ]] || falha "não há BACKUP_PASSPHRASE em $outro"
  printf '%s\n' "$senha"
}

# abrir_copia ARQUIVO PASTA: decifra e extrai banco.dump, manifesto.json e env.prod. A senha vem do ambiente, do
# backup.env ou é perguntada. Vai pelo ambiente para o openssl, fora da lista de processos.
abrir_copia() {
  local senha
  senha="${BACKUP_PASSPHRASE:-$(senha_da_copia)}"
  if [[ -z "$senha" ]]; then
    read -r -s -p "Senha do backup: " senha
    echo
  fi
  BACKUP_PASSPHRASE="$senha" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE <"$1" 2>/dev/null |
    tar -C "$2" -xzf - 2>/dev/null || falha "não consegui abrir a cópia: senha errada ou arquivo danificado."
}
