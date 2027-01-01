# Compare the electricity that local models use

[Watt Check](https://github.com/JissinTom/watt-check) compares how much electricity models on your own computer use for the same amount of text.

```sh
git clone https://github.com/JissinTom/watt-check.git
cd watt-check
node watt-check.js example-runs.csv
```

The example file has made-up numbers. To get real ones with Ollama, use a model you have installed:

```sh
ollama run llama3.2:1b --verbose "Explain rain in 100 words"
```

It shows the tokens as "eval count" and the seconds as "eval duration". Read the watts from a plug-in power meter while the model is answering, and put all three in your own file.

On a Mac laptop, you do not need a meter. This measures a model with the power sensor inside the Mac. It needs Ollama to be running, and takes about six minutes:

```sh
node measure-mac.js llama3.2:1b >> runs.csv
node watt-check.js runs.csv
```

My own measurements are in the repository. On a MacBook Air with an Apple M5 chip, llama3.2:1b used 44% less energy than llama3.2:3b for the same amount of text:

```sh
node watt-check.js my-runs.csv
```
