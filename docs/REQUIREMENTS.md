# Requisitos Base

- **Registro de Usuários:** A aplicação deve permitir o registro de vários usuários utilizando *username* e *password*, armazenando os dados de registro de forma segura em banco de dados.


- **Autenticação Segura:** A aplicação deve autenticar os usuários sem expor os seus dados de registro.


- **Usuários Online:** A aplicação deve ser capaz de mostrar os usuários que estão atualmente *online*.


- **Criação e Gestão de Partidas:**
  - Os usuários devem poder criar uma nova partida e convidar qualquer usuário que esteja *online*.


  - Os usuários devem poder aceitar ou rejeitar um convite para uma nova partida.


- **Sincronização do Jogo:**
  - Os usuários devem ser capazes de atualizar o estado do tabuleiro de acordo com o seu turno (realizar uma jogada).


  - O estado do tabuleiro deve ser atualizado para ambos os jogadores simultaneamente em tempo real.




- **Resultado Final:** A aplicação deve exibir o resultado final do jogo (vencedor, perdedor, empate) para ambos os usuários assim que a partida terminar.


- **Abandono/Desistência:** A aplicação deve permitir que um jogador abandone o jogo em andamento e conceda a vitória ao adversário.


- **Monitoramento e Logs:** A aplicação deve monitorar e registrar os eventos de execução do servidor (*logging* de jogadores, início/fim de partidas, erros, etc.). É desejável persistir essas informações no banco de dados.



---

# Requisitos Opcionais (*Nice-to-Have*)

- **Placar (*Scoreboard* / Ranking):** Manter um ranking público dos jogadores de acordo com a quantidade de partidas ganhas e empates.


- **Jogador Bot (*Bot Player*):** Possibilidade de criar um jogador virtual (*Player vs. Computer*), gerenciado diretamente pelo servidor.


- **Simulação de Falhas e Reconexão:** Projetar a aplicação para que, em caso de desconexão, o jogador consiga reconectar-se à partida já iniciada.


- **Painel do Servidor (*Server Dashboard*):** Criar uma interface administrativa em tempo real mostrando usuários conectados, jogos ativos, estatísticas de conexão e erros.


- **Implantação em Nuvem:** Implantar a aplicação na nuvem para realizar testes externos.