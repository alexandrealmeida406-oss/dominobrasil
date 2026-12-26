#!/usr/bin/env bash
# Mede DNS, conexão, TLS e TTFB do site (10 vezes cada endereço), direto da máquina do GitHub, sem intermediário.
for u in https://clubedodomino.com.br/ https://www.clubedodomino.com.br/ https://clubedodomino.com.br/manifest.json; do
  echo "== $u"
  for i in $(seq 1 10); do
    curl -s -o /dev/null -H 'Cache-Control: no-cache' -w "%{http_code} dns=%{time_namelookup} conexao=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}\n" "$u"
  done
done
curl -sI https://clubedodomino.com.br/ | grep -iE "^(cf-ray|cf-cache-status|server|age):"
