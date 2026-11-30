---
id: <F-101>
abilities:
  - <abilities/<ability>/<contract>.<ext>>
---

# Техническая реализация: {feature title} 

<!--- Omit if none
## Рассмотренные альтернативы
| Альтернатива | Причина отклонения |
|--------|--------------|
| {alternative} | {reason} |
-->

## Выбранное решение
{Chosen approach in one-two sentence, at most 200 characters}

## Компоненты
| Компонент | Операция              | Назначение     |
|-----------|-----------------------|----------------|
| {name}    | {created or modified} | {what it does} |

## Диаграммы взаимодействия
{Any interaction flows that could be helpfully. Mermaid format.}
```mermaid
sequenceDiagram
    participant A as <component>
    participant B as <component>
    A->>B: <message>
```

## Форматы и хранение данных
{Composition and format of transferred and stored data}

## Коды ошибок
| Код    | Значение  | Сценарий |
|--------|-----------|----------|
| {code} | {meaning} | #{n}     |

## Инфраструктура и ресурсы
{Infrastructure components and required resources. Write "No changes" when none.}

## Возможности системы
<!--- choose the most suitable format:
| Возможность                                   | Изменение                   |
|-----------------------------------------------|-----------------------------|
| [{ability}]({absolute-path: abilities/... })} | {created, or what modified} |

or:
{Deltas of existing (in abilities) OpenAPI/AsyncAPI schemas}
-->

## Покрытие требований
| Сценарий | Где это обрабатывается |
|----------|------------------------|
| #{n}     | {component or flow}    |

| NFR    | Где это обрабатывается |
|--------|------------------------|
| {item} | {component or flow}    |
