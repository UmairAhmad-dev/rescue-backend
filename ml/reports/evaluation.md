# Simulated rule imitation

Synthetic rule labels only. No clinical validation. Validation macro averages exclude absent P3. Only one test P3. Rule baseline defines the target.

Selected Decision Tree@sim1-d91d043e83

| Split | Model | Accuracy | Macro precision | Macro recall | Macro F1 | P1 recall | Under | Median ms |
|---|---|---|---|---|---|---|---|---|
|validation|Decision Tree|1.0000|1.0000|1.0000|1.0000|1.0000|0|3.88|
|validation|Random Forest|1.0000|1.0000|1.0000|1.0000|1.0000|0|21.36|
|validation|Logistic Regression|1.0000|1.0000|1.0000|1.0000|1.0000|0|7.77|
|test|Decision Tree|0.9962|0.6571|0.6667|0.6618|1.0000|0|12.09|
|test|Random Forest|0.9923|0.6637|0.6569|0.6602|1.0000|0|42.45|
|test|Logistic Regression|0.9962|0.6571|0.6667|0.6618|1.0000|0|10.81|
|test|Rule baseline|1.0000|1.0000|1.0000|1.0000|1.0000|0|-|

Rows indicate rule labels and columns indicate predictions. See evaluation.json for per-class scores.
![Decision Tree](Decision_Tree.svg)
![Random Forest](Random_Forest.svg)
![Logistic Regression](Logistic_Regression.svg)
![Rule baseline](Rule_baseline.svg)
