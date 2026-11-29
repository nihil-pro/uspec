# Review protocol
1. [ ] Run the uspec helper with the `advisor` command and continue only if `allowed` is true. If `allowed` is true – the cap is reached. Stop looping: show the human the unresolved remarks and let them decide.
2. [ ] Launch the `uspec-advisor` agent with nothing but absolute paths to the artifact and rules. In background mode, so it can be continued with `send_message`!
3. [ ] Wait for its completion notification and do not poll its output.
4. [ ] When advisor answer with `NEEDS_INPUT`, it start a questions loop. You:
   - Do not show this exchange to the user as a discussion, and do not ask the user about it, **unless you cannot answer a question from what you know**: then ask the user only that gap, as a normal interview question.
   - Answer every question yourself from the artifact, the source artifacts or the interview history, and reply with `send_message(task_id, <answers per question>)`;
   - Allow at most 3 question rounds per review round; after that tell the advisor to proceed without answers (it will mark its assumptions as remarks);
5. [ ] Fix every remark you agree with, or report remarks it rejects with a reason. 

The human is the final reviewer. The advisor lowers the human's load; it does not replace it.