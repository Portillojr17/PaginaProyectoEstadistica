document.addEventListener('DOMContentLoaded', function() {
    
    // --- LÓGICA PARA CÁLCULO DE PARÁMETROS (λ y Media/μ) ---
    const inputParametro = document.getElementById('inputParametro');
    const btnCalcularParametro = document.getElementById('btnCalcularParametro');
    const resultadoParametro = document.getElementById('resultadoParametro');

    if (btnCalcularParametro) {
        btnCalcularParametro.addEventListener('click', function() {
            const valor = parseFloat(inputParametro.value);
            const parametroACalcular = document.querySelector('input[name="parametro_a_calcular"]:checked') ?
                                        document.querySelector('input[name="parametro_a_calcular"]:checked').value :
                                        null;

            if (isNaN(valor) || valor <= 0) {
                resultadoParametro.innerHTML = '<p class="resultado-interpretacion" style="color: #D32F2F;">Por favor, introduce un valor positivo válido.</p>';
                return;
            }
            if (!parametroACalcular) {
                resultadoParametro.innerHTML = '<p class="resultado-interpretacion" style="color: #D32F2F;">Por favor, selecciona qué parámetro quieres calcular (λ o Media).</p>';
                return;
            }

            let resultado = '';
            if (parametroACalcular === 'lambda') {
                const lambda = 1 / valor;
                resultado = `<span class="resultado-valor">λ = ${lambda.toFixed(4)}</span>
                             <span class="resultado-interpretacion">Tasa (λ) calculada a partir de la Media (μ) = ${valor}.</span>`;
            } else {
                const media = 1 / valor;
                resultado = `<span class="resultado-valor">μ = ${media.toFixed(4)}</span>
                             <span class="resultado-interpretacion">Media (μ) calculada a partir de la Tasa (λ) = ${valor}.</span>`;
            }
            
            resultadoParametro.innerHTML = resultado;
        });
    }


    // --- LÓGICA PARA CÁLCULO DE PROBABILIDAD (Sustituye a calcularExponencial original) ---
    // Usamos nuevos IDs para reflejar el HTML con múltiples opciones
    const lambdaProbabilidad = document.getElementById('lambdaProbabilidad') || document.getElementById('lambda');
    const x1Input = document.getElementById('x1') || document.getElementById('x');
    const x2Group = document.getElementById('x2-group');
    const x2Input = document.getElementById('x2');
    const radioButtons = document.querySelectorAll('input[name="tipo_probabilidad"]');
    const btnCalcularProbabilidad = document.getElementById('btnCalcularProbabilidad') || document.getElementById('btnCalcular');
    const resultadoProbabilidad = document.getElementById('resultadoProbabilidad') || document.getElementById('resultado');
    const canvasGrafico = document.getElementById('grafico');
    let chartInstance = null;
    
    // Función de Distribución Acumulada (CDF): P(X <= x) = 1 - e^(-λx)
    function cdf(lambda, x) {
        if (x < 0) return 0;
        return 1 - Math.exp(-lambda * x);
    }
    
    // Función de Densidad de Probabilidad (PDF): f(x) = λ * e^(-λx)
    function pdf(lambda, x) {
        if (x < 0) return 0;
        return lambda * Math.exp(-lambda * x);
    }


    if (radioButtons.length > 0) {
        radioButtons.forEach(radio => {
            radio.addEventListener('change', function() {
                if (this.value === 'entre') {
                    if(x2Group) x2Group.style.display = 'block';
                    if(x1Input) x1Input.previousElementSibling.textContent = 'Valor de tiempo (x₁):';
                } else {
                    if(x2Group) x2Group.style.display = 'none';
                    if(x1Input) x1Input.previousElementSibling.textContent = 'Valor de tiempo (x):';
                }
            });
        });
        
        // Estado inicial
        if (document.getElementById('probMenor') && document.getElementById('probMenor').checked) {
            if(x2Group) x2Group.style.display = 'none';
            if(x1Input) x1Input.previousElementSibling.textContent = 'Valor de tiempo (x):';
        }
    }


    if (btnCalcularProbabilidad) {
        btnCalcularProbabilidad.addEventListener('click', function() {
            // Asumiendo que lambdaProbabilidad y x1Input existen
            const lambda = parseFloat(lambdaProbabilidad.value);
            const x1 = parseFloat(x1Input.value);
            
            const tipo = document.querySelector('input[name="tipo_probabilidad"]:checked') ? 
                         document.querySelector('input[name="tipo_probabilidad"]:checked').value :
                         'menor'; // Default al caso menor si no hay radios

            let resultado = 0;
            let formula = '';
            let x2 = 0;

            if (isNaN(lambda) || lambda <= 0 || isNaN(x1) || x1 < 0) {
                resultadoProbabilidad.innerHTML = `
                    <span class="resultado-valor" style="color: #D32F2F;">Error</span>
                    <span class="resultado-interpretacion">Asegúrate que λ > 0 y x ≥ 0.</span>
                `;
                if (chartInstance) chartInstance.destroy();
                return;
            }

            switch (tipo) {
                case 'menor':
                    resultado = cdf(lambda, x1);
                    formula = `P(X \\le ${x1}) = 1 - e^{-\\lambda \\cdot ${x1}}`;
                    break;
                case 'mayor':
                    resultado = 1 - cdf(lambda, x1);
                    formula = `P(X > ${x1}) = e^{-\\lambda \\cdot ${x1}}`;
                    break;
                case 'entre':
                    x2 = parseFloat(x2Input.value);
                    if (isNaN(x2) || x2 <= x1) {
                        resultadoProbabilidad.innerHTML = `
                            <span class="resultado-valor" style="color: #D32F2F;">Error</span>
                            <span class="resultado-interpretacion">Para P(x₁ ≤ X ≤ x₂), x₂ debe ser mayor que x₁.</span>
                        `;
                        if (chartInstance) chartInstance.destroy();
                        return;
                    }
                    resultado = cdf(lambda, x2) - cdf(lambda, x1);
                    formula = `P(${x1} \\le X \\le ${x2}) = F(${x2}) - F(${x1})`;
                    break;
            }
            
            const resultadoPorcentaje = (resultado * 100).toFixed(2) + '%';
            
            resultadoProbabilidad.innerHTML = `
                <span class="resultado-valor">${resultado.toFixed(6)}</span>
                <span class="resultado-interpretacion">Probabilidad ${formula.replace(/\\le/g, '≤').replace(/\\cdot/g, '·')} (${resultadoPorcentaje})</span>
            `;
            
            actualizarGrafico(lambda, x1, x2, tipo);
        });
    }

    // --- LÓGICA DE GRÁFICO (Chart.js) ---
    function actualizarGrafico(lambda, x1, x2, tipo) {
        if (!canvasGrafico || typeof Chart === 'undefined') return;

        if (chartInstance) {
            chartInstance.destroy();
        }

        const max_x = Math.max(x1, x2 || 0, (1 / lambda) * 4);
        const dataPoints = [];

        for (let x = 0; x <= max_x; x += max_x / 100) {
            dataPoints.push({ x: x, y: pdf(lambda, x) });
        }

        const backgroundColors = dataPoints.map(point => {
            let x = point.x;
            if (tipo === 'menor' && x <= x1) {
                return 'rgba(255, 99, 132, 0.4)';
            } else if (tipo === 'mayor' && x > x1) {
                return 'rgba(54, 162, 235, 0.4)';
            } else if (tipo === 'entre' && x >= x1 && x <= x2) {
                return 'rgba(75, 192, 192, 0.4)';
            }
            return 'transparent';
        });

        chartInstance = new Chart(canvasGrafico, {
            type: 'line',
            data: {
                datasets: [{
                    label: `f(x) (λ = ${lambda.toFixed(2)})`,
                    data: dataPoints,
                    backgroundColor: backgroundColors,
                    borderColor: 'rgba(0, 0, 0, 1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    tension: 0.4,
                    fill: {
                        target: 'origin',
                        above: (context) => backgroundColors[context.dataIndex]
                    }
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        type: 'linear',
                        position: 'bottom',
                        min: 0,
                        title: {
                            display: true,
                            text: 'x (Tiempo)'
                        }
                    },
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: 'f(x)'
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: true
                    },
                    tooltip: {
                        callbacks: {
                            title: (context) => `x: ${context[0].parsed.x.toFixed(2)}`,
                            label: (context) => `f(x): ${context.parsed.y.toFixed(4)}`
                        }
                    }
                }
            }
        });
    }

});