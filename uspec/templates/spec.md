---
id: <id>
intent: <id>
---

# <feature title>
{Summary. What the feature does for the user/system? One-two sentence, at most 200 characters}

<!--- Omit whenever possible
## Глоссарий
| Термин | Определение |
|--------|--------------|
| {term} | {definition} |
-->

## Сценарии
### #{N} <short name>
- **Когда** <event or action, with its preconditions>
- **Тогда** <observable result>

### #{N} <short name: error or exception case>
- **Когда** <event or action>
- **Тогда** <observable result>

<!--- Uncomment when behaviour depends on an external system we do not control
## Интерфейс взаимодействия с {system-name}
{Api/protocol and data format as given}
-->

<!--- Uncomment when this spec impact other specs
## Влияние на существующий функционал
- `<feature-id>`: {one-line reason}
-->

## Нефункциональные требования
| Метрика                     | Значение               | Как проверяется |
|-----------------------------|------------------------|-----------------|
| {Item}                      | {value or N/A: reason} | {how}           |